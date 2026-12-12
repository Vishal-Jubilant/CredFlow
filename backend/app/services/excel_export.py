import calendar
import io
import re
from collections import OrderedDict
from datetime import datetime

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

from app.models import Incentive, IncentiveStage

DEFAULT_RATES = {
    "Fresh - Own": 0.05,
    "Fresh - Partner": 0.025,
    "Ardent": 0.06,
    "Renewal": 0.02,
    "Daily Int": 2.5,
}

COMPANY_ORDER = ["JC", "ASQ", "ACE", "SS", "NA", "ARDENT"]

_THIN = Side(border_style="thin", color="D1D5DB")
_BORDER = Border(left=_THIN, right=_THIN, top=_THIN, bottom=_THIN)
_HEADER_FONT = Font(name="Calibri", size=11, bold=True, color="0F172A")
_NAVY_HEADER_FONT = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
_BODY_FONT = Font(name="Calibri", size=11, color="111827")
_BOLD_FONT = Font(name="Calibri", size=11, bold=True, color="111827")

_FILL_CYAN = PatternFill(fill_type="solid", fgColor="00FFFF")
_FILL_YELLOW = PatternFill(fill_type="solid", fgColor="FFD966")
_FILL_BLUE = PatternFill(fill_type="solid", fgColor="B4C6E7")
_FILL_NAVY = PatternFill(fill_type="solid", fgColor="1F4E78")
_FILL_GRAY = PatternFill(fill_type="solid", fgColor="F2F4F7")

_NUM_FMT_REGULAR = '###,##0.##;-###,##0.##;"-"'
_NUM_FMT_DASH = '###,##0.##;-###,##0.##;"-"'
_NUM_FMT_INTEGER = "###,##0"
_NUM_FMT_PCT = "0.00%"


def _clean_sheet_title(name: str, used: set[str]) -> str:
    cleaned = re.sub(r"[\\/*?:\[\]]", " ", (name or "Recipient").strip())
    cleaned = re.sub(r"\s+", " ", cleaned).strip() or "Recipient"
    base = cleaned[:31]
    candidate = base
    suffix = 2
    while candidate.lower() in used:
        tag = f" {suffix}"
        candidate = f"{base[: 31 - len(tag)]}{tag}"
        suffix += 1
    used.add(candidate.lower())
    return candidate


def _format_indian_amount(value: float) -> str:
    rounded = round(float(value or 0), 2)
    neg = rounded < 0
    abs_val = abs(rounded)
    int_part = int(abs_val)
    frac_part = abs_val - int_part
    s = str(int_part)
    if len(s) > 3:
        last3 = s[-3:]
        rest = s[:-3]
        groups = []
        while len(rest) > 2:
            groups.append(rest[-2:])
            rest = rest[:-2]
        if rest:
            groups.append(rest)
        formatted_int = ",".join(reversed(groups)) + "," + last3
    else:
        formatted_int = s
    if frac_part >= 0.005:
        frac_str = f"{abs_val:.2f}".split(".")[1].rstrip("0")
        out = f"{formatted_int}.{frac_str}" if frac_str else formatted_int
    else:
        out = formatted_int
    return f"-{out}" if neg else out


def _format_dd_mm_yyyy(date_str: str | None) -> str:
    clean = str(date_str or "").strip()
    for fmt in ("%Y-%m-%d", "%d-%m-%Y"):
        try:
            return datetime.strptime(clean, fmt).strftime("%d-%m-%Y")
        except ValueError:
            continue
    return clean or "—"


def _sort_key_yyyy_mm_dd(date_str: str | None) -> str:
    clean = str(date_str or "").strip()
    for fmt in ("%Y-%m-%d", "%d-%m-%Y"):
        try:
            return datetime.strptime(clean, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return clean


def _extract_month_name(item: Incentive) -> str:
    approval = item.approval or {}
    if item.incentive_type == "Daily Int" and approval.get("dailyIntMonth"):
        return str(approval["dailyIntMonth"])
    clean = str(item.disbursed_date or "").strip()
    for fmt in ("%Y-%m-%d", "%d-%m-%Y"):
        try:
            dt = datetime.strptime(clean, fmt)
            return calendar.month_name[dt.month]
        except ValueError:
            continue
    return "—"


def _daily_tier_rate(daily_interest: float) -> float:
    amt = float(daily_interest or 0)
    if amt < 300:
        return 0.0
    if amt >= 500:
        return 7.5
    if amt >= 400:
        return 5.0
    return 2.5


def _regular_rate_pct(item: Incentive) -> float:
    approval = item.approval or {}
    raw_rate = approval.get("ratePct")
    if raw_rate is not None:
        try:
            return float(raw_rate)
        except (TypeError, ValueError):
            pass
    return DEFAULT_RATES.get(item.incentive_type or "Fresh - Own", 0.05)


def _extract_allocations(item: Incentive) -> list[dict]:
    allocs = item.allocations if isinstance(item.allocations, list) else []
    if allocs:
        return allocs
    return [
        {
            "company": "—",
            "principal": float(item.amount or 0),
            "dailyInterest": 0,
            "noOfDays": 0,
        }
    ]


def _style_cell(cell, *, font=None, fill=None, align=None, border=None, num_format=None) -> None:
    if font is not None:
        cell.font = font
    if fill is not None:
        cell.fill = fill
    if align is not None:
        cell.alignment = align
    if border is not None:
        cell.border = border
    if num_format is not None:
        cell.number_format = num_format


def _autosize_sheet(ws, min_width: int = 10, max_width: int = 28) -> None:
    for col in ws.columns:
        col_letter = get_column_letter(col[0].column)
        longest = 0
        for cell in col:
            val = cell.value
            if val is None or (isinstance(val, str) and val.startswith("=")):
                continue
            longest = max(longest, len(str(val)))
        ws.column_dimensions[col_letter].width = min(max(longest + 3, min_width), max_width)


def build_incentive_report_xlsx(items: list[Incentive]) -> bytes:
    """Builds the per-recipient Excel workbook matching the Incentive Report template."""
    wb = Workbook()
    default_ws = wb.active
    used_titles: set[str] = set()

    grouped: OrderedDict[str, list[Incentive]] = OrderedDict()
    for item in items:
        key = (item.recipient or "Member").strip() or "Member"
        grouped.setdefault(key, []).append(item)

    if not grouped:
        ws = default_ws
        ws.title = "Incentive Report"
        ws["A1"] = "No matching incentive records"
        ws["A1"].font = _BOLD_FONT
        buf = io.BytesIO()
        wb.save(buf)
        return buf.getvalue()

    wb.remove(default_ws)

    for recipient_name, records in grouped.items():
        ws = wb.create_sheet(title=_clean_sheet_title(recipient_name, used_titles))
        regular_items = [r for r in records if (r.incentive_type or "") != "Daily Int"]
        daily_items = [r for r in records if (r.incentive_type or "") == "Daily Int"]

        # Preserve canonical CredFlow company column ordering + any additional company codes.
        seen_companies: list[str] = []
        raw_company_set: set[str] = set()
        for rec in regular_items:
            for alloc in _extract_allocations(rec):
                comp = str(alloc.get("company") or "").strip().upper()
                if comp and comp != "—":
                    raw_company_set.add(comp)
        for comp in COMPANY_ORDER:
            if comp in raw_company_set:
                seen_companies.append(comp)
                raw_company_set.remove(comp)
        for comp in sorted(raw_company_set):
            seen_companies.append(comp)
        if not seen_companies:
            seen_companies = ["ACE", "ARDENT"]

        num_comp = len(seen_companies)
        comp_start_col = 5  # E
        comp_end_col = comp_start_col + num_comp - 1
        client_col_1 = comp_end_col + 1  # Block 1 last column ("CLIENT")
        amount_col_2 = comp_end_col + 1  # Block 2 "AMOUNT"
        share_col_2 = comp_end_col + 2   # Block 2 "SHARE"

        total_regular_loan = sum(
            float(
                rec.amount
                if rec.amount is not None
                else sum(float(a.get("principal") or 0) for a in _extract_allocations(rec))
            )
            for rec in regular_items
        )
        ws["A1"] = f"{recipient_name.upper()} - {_format_indian_amount(total_regular_loan)}"
        ws["A1"].font = Font(name="Calibri", size=12, bold=True, color="0F172A")

        # ---------------- Block 1: Regular Principal Table ----------------
        row_b1_hdr = 2
        b1_headers = ["S.No", "DATE", "NAME", "LOAN AMOUNT", *seen_companies, "CLIENT"]
        for c_idx, title in enumerate(b1_headers, start=1):
            cell = ws.cell(row=row_b1_hdr, column=c_idx, value=title)
            _style_cell(
                cell,
                font=_HEADER_FONT,
                fill=_FILL_CYAN,
                align=Alignment(horizontal="center", vertical="center"),
                border=_BORDER,
            )

        b1_start = 3
        curr_row = b1_start
        for sno, rec in enumerate(regular_items, start=1):
            allocs = _extract_allocations(rec)
            comp_sums: dict[str, float] = {}
            loan_total = 0.0
            for alloc in allocs:
                p = float(alloc.get("principal") or 0)
                loan_total += p
                comp = str(alloc.get("company") or "").strip().upper()
                if comp:
                    comp_sums[comp] = comp_sums.get(comp, 0.0) + p
            if rec.amount is not None and loan_total <= 0:
                loan_total = float(rec.amount)

            _style_cell(ws.cell(row=curr_row, column=1, value=sno), font=_BODY_FONT, align=Alignment(horizontal="center"), border=_BORDER)
            _style_cell(ws.cell(row=curr_row, column=2, value=_format_dd_mm_yyyy(rec.disbursed_date)), font=_BODY_FONT, align=Alignment(horizontal="center"), border=_BORDER)
            _style_cell(ws.cell(row=curr_row, column=3, value=(rec.client_name or "").upper()), font=_BODY_FONT, border=_BORDER)
            _style_cell(ws.cell(row=curr_row, column=4, value=round(loan_total, 2)), font=_BODY_FONT, border=_BORDER, num_format=_NUM_FMT_REGULAR)

            for offset, comp in enumerate(seen_companies):
                val = comp_sums.get(comp)
                c = ws.cell(row=curr_row, column=comp_start_col + offset, value=round(val, 2) if val else None)
                _style_cell(c, font=_BODY_FONT, border=_BORDER, num_format=_NUM_FMT_REGULAR)

            _style_cell(
                ws.cell(row=curr_row, column=client_col_1, value=(rec.incentive_type or "Fresh - Own").upper()),
                font=_BODY_FONT,
                border=_BORDER,
            )
            curr_row += 1

        b1_end = curr_row - 1
        row_b1_tot = curr_row
        _style_cell(ws.cell(row=row_b1_tot, column=3, value="Total"), font=_BOLD_FONT, border=_BORDER)
        tot_d1 = ws.cell(
            row=row_b1_tot,
            column=4,
            value=f"=SUM(D{b1_start}:D{b1_end})" if b1_end >= b1_start else 0,
        )
        _style_cell(tot_d1, font=_BOLD_FONT, border=_BORDER, num_format=_NUM_FMT_REGULAR)

        # ---------------- Block 2: Regular Incentive / Commission Table ----------------
        row_b2_hdr = row_b1_tot + 3
        b2_headers = ["S.No", "DATE", "NAME", "LOAN AMOUNT", *seen_companies, "AMOUNT", "SHARE"]
        for c_idx, title in enumerate(b2_headers, start=1):
            cell = ws.cell(row=row_b2_hdr, column=c_idx, value=title)
            _style_cell(
                cell,
                font=_HEADER_FONT,
                fill=_FILL_YELLOW,
                align=Alignment(horizontal="center", vertical="center"),
                border=_BORDER,
            )

        b2_start = row_b2_hdr + 1
        curr_row = b2_start
        first_comp_letter = get_column_letter(comp_start_col)
        last_comp_letter = get_column_letter(comp_end_col)

        for idx, rec in enumerate(regular_items, start=1):
            b1_r = b1_start + idx - 1
            rate_factor = round(_regular_rate_pct(rec) / 100.0, 8)
            loan_val = float(
                rec.amount
                if rec.amount is not None
                else sum(float(a.get("principal") or 0) for a in _extract_allocations(rec))
            )

            _style_cell(ws.cell(row=curr_row, column=1, value=idx), font=_BODY_FONT, align=Alignment(horizontal="center"), border=_BORDER)
            _style_cell(ws.cell(row=curr_row, column=2, value=_format_dd_mm_yyyy(rec.disbursed_date)), font=_BODY_FONT, align=Alignment(horizontal="center"), border=_BORDER)
            _style_cell(ws.cell(row=curr_row, column=3, value=(rec.client_name or "").upper()), font=_BODY_FONT, border=_BORDER)
            _style_cell(ws.cell(row=curr_row, column=4, value=round(loan_val, 2)), font=_BODY_FONT, border=_BORDER, num_format=_NUM_FMT_REGULAR)

            for offset in range(num_comp):
                c_col = comp_start_col + offset
                c_letter = get_column_letter(c_col)
                formula_cell = ws.cell(row=curr_row, column=c_col, value=f"={c_letter}{b1_r}*{rate_factor}")
                _style_cell(formula_cell, font=_BODY_FONT, border=_BORDER, num_format=_NUM_FMT_DASH)

            amt_cell = ws.cell(
                row=curr_row,
                column=amount_col_2,
                value=f"=SUM({first_comp_letter}{curr_row}:{last_comp_letter}{curr_row})",
            )
            _style_cell(amt_cell, font=_BODY_FONT, border=_BORDER, num_format=_NUM_FMT_DASH)
            _style_cell(
                ws.cell(row=curr_row, column=share_col_2, value=(rec.incentive_type or "Fresh - Own").upper()),
                font=_BODY_FONT,
                border=_BORDER,
            )
            curr_row += 1

        b2_end = curr_row - 1
        row_b2_tot = curr_row
        _style_cell(ws.cell(row=row_b2_tot, column=3, value="Total"), font=_BOLD_FONT, border=_BORDER)
        for c_col in [4, *range(comp_start_col, comp_end_col + 1), amount_col_2]:
            col_l = get_column_letter(c_col)
            tot_c = ws.cell(
                row=row_b2_tot,
                column=c_col,
                value=f"=SUM({col_l}{b2_start}:{col_l}{b2_end})" if b2_end >= b2_start else 0,
            )
            _style_cell(tot_c, font=_BOLD_FONT, border=_BORDER, num_format=_NUM_FMT_DASH)

        regular_total_ref = f"{get_column_letter(amount_col_2)}{row_b2_tot}"

        # ---------------- Block 3 & Block 4: Daily Interest + Grand Total Box ----------------
        daily_rows_flat: list[tuple[Incentive, dict]] = []
        for rec in daily_items:
            for alloc in _extract_allocations(rec):
                daily_rows_flat.append((rec, alloc))

        row_cursor = row_b2_tot + 3
        daily_total_ref = None

        if daily_rows_flat:
            ws.cell(row=row_cursor, column=3, value="DAILY INTEREST").font = _BOLD_FONT
            row_b3_hdr = row_cursor + 1
            b3_headers = ["S.No", "DATE", "NAME", "LOAN AMOUNT", "INTRST AMT", "DAYS", "PERCENTAGE", "RE", "CLIENT"]
            for c_idx, title in enumerate(b3_headers, start=1):
                cell = ws.cell(row=row_b3_hdr, column=c_idx, value=title)
                _style_cell(
                    cell,
                    font=_HEADER_FONT,
                    fill=_FILL_CYAN,
                    align=Alignment(horizontal="center", vertical="center"),
                    border=_BORDER,
                )

            b3_start = row_b3_hdr + 1
            curr_row = b3_start
            for sno, (rec, alloc) in enumerate(daily_rows_flat, start=1):
                principal_val = float(alloc.get("principal") or 0)
                daily_int_val = float(alloc.get("dailyInterest") or 0)
                days_val = float(alloc.get("noOfDays") or 0)
                pct_val = _daily_tier_rate(daily_int_val) / 100.0

                _style_cell(ws.cell(row=curr_row, column=1, value=sno), font=_BODY_FONT, align=Alignment(horizontal="center"), border=_BORDER)
                _style_cell(ws.cell(row=curr_row, column=2, value=_format_dd_mm_yyyy(rec.disbursed_date)), font=_BODY_FONT, align=Alignment(horizontal="center"), border=_BORDER)
                _style_cell(ws.cell(row=curr_row, column=3, value=(rec.client_name or "").upper()), font=_BODY_FONT, border=_BORDER)
                _style_cell(ws.cell(row=curr_row, column=4, value=round(principal_val, 2)), font=_BODY_FONT, border=_BORDER, num_format=_NUM_FMT_REGULAR)
                _style_cell(ws.cell(row=curr_row, column=5, value=round(daily_int_val, 2)), font=_BODY_FONT, border=_BORDER, num_format=_NUM_FMT_REGULAR)
                _style_cell(ws.cell(row=curr_row, column=6, value=days_val), font=_BODY_FONT, align=Alignment(horizontal="center"), border=_BORDER)
                _style_cell(ws.cell(row=curr_row, column=7, value=pct_val), font=_BODY_FONT, border=_BORDER, num_format=_NUM_FMT_PCT)
                _style_cell(ws.cell(row=curr_row, column=8, value=round(principal_val, 2)), font=_BODY_FONT, border=_BORDER, num_format=_NUM_FMT_REGULAR)
                _style_cell(ws.cell(row=curr_row, column=9, value="DAILY INT"), font=_BODY_FONT, border=_BORDER)
                curr_row += 1

            b3_end = curr_row - 1
            row_b3_tot = curr_row
            _style_cell(ws.cell(row=row_b3_tot, column=3, value="Total"), font=_BOLD_FONT, border=_BORDER)
            _style_cell(
                ws.cell(row=row_b3_tot, column=4, value=f"=SUM(D{b3_start}:D{b3_end})"),
                font=_BOLD_FONT,
                border=_BORDER,
                num_format=_NUM_FMT_REGULAR,
            )

            # Block 4: Daily Interest Calculation Table
            row_b4_hdr = row_b3_tot + 3
            b4_headers = ["S.No", "DATE", "NAME", "LOAN AMOUNT", "INTRST AMT", "DAYS", "PERCENTAGE", "RE", "AMOUNT", "SHARE"]
            for c_idx, title in enumerate(b4_headers, start=1):
                cell = ws.cell(row=row_b4_hdr, column=c_idx, value=title)
                _style_cell(
                    cell,
                    font=_HEADER_FONT,
                    fill=_FILL_YELLOW,
                    align=Alignment(horizontal="center", vertical="center"),
                    border=_BORDER,
                )

            b4_start = row_b4_hdr + 1
            curr_row = b4_start
            for idx, (rec, alloc) in enumerate(daily_rows_flat, start=1):
                principal_val = float(alloc.get("principal") or 0)
                daily_int_val = float(alloc.get("dailyInterest") or 0)
                days_val = float(alloc.get("noOfDays") or 0)
                pct_val = _daily_tier_rate(daily_int_val) / 100.0

                _style_cell(ws.cell(row=curr_row, column=1, value=idx), font=_BODY_FONT, align=Alignment(horizontal="center"), border=_BORDER)
                _style_cell(ws.cell(row=curr_row, column=2, value=_format_dd_mm_yyyy(rec.disbursed_date)), font=_BODY_FONT, align=Alignment(horizontal="center"), border=_BORDER)
                _style_cell(ws.cell(row=curr_row, column=3, value=(rec.client_name or "").upper()), font=_BODY_FONT, border=_BORDER)
                _style_cell(ws.cell(row=curr_row, column=4, value=round(principal_val, 2)), font=_BODY_FONT, border=_BORDER, num_format=_NUM_FMT_REGULAR)
                _style_cell(ws.cell(row=curr_row, column=5, value=round(daily_int_val, 2)), font=_BODY_FONT, border=_BORDER, num_format=_NUM_FMT_REGULAR)
                _style_cell(ws.cell(row=curr_row, column=6, value=days_val), font=_BODY_FONT, align=Alignment(horizontal="center"), border=_BORDER)
                _style_cell(ws.cell(row=curr_row, column=7, value=pct_val), font=_BODY_FONT, border=_BORDER, num_format=_NUM_FMT_PCT)
                _style_cell(ws.cell(row=curr_row, column=8, value=f"=E{curr_row}*F{curr_row}*G{curr_row}"), font=_BODY_FONT, border=_BORDER, num_format=_NUM_FMT_REGULAR)
                _style_cell(ws.cell(row=curr_row, column=9, value=f"=SUM(H{curr_row})"), font=_BODY_FONT, border=_BORDER, num_format=_NUM_FMT_REGULAR)
                _style_cell(ws.cell(row=curr_row, column=10, value="DAILY INT"), font=_BODY_FONT, border=_BORDER)
                curr_row += 1

            b4_end = curr_row - 1
            row_b4_tot = curr_row
            _style_cell(ws.cell(row=row_b4_tot, column=3, value="Total"), font=_BOLD_FONT, border=_BORDER)
            for c_col in (4, 8, 9):
                col_l = get_column_letter(c_col)
                _style_cell(
                    ws.cell(row=row_b4_tot, column=c_col, value=f"=SUM({col_l}{b4_start}:{col_l}{b4_end})"),
                    font=_BOLD_FONT,
                    border=_BORDER,
                    num_format=_NUM_FMT_REGULAR,
                )
            daily_total_ref = f"I{row_b4_tot}"
            gt_row = row_b4_hdr
            gt_col_label = 12  # L
        else:
            gt_row = row_cursor
            gt_col_label = 12  # L

        gt_col_val = gt_col_label + 1  # M
        gt_val_letter = get_column_letter(gt_col_val)

        _style_cell(
            ws.cell(row=gt_row, column=gt_col_label, value="Grand total"),
            font=_BOLD_FONT,
            fill=_FILL_BLUE,
            border=_BORDER,
        )
        _style_cell(
            ws.cell(row=gt_row, column=gt_col_val, value="total amount"),
            font=_BOLD_FONT,
            fill=_FILL_BLUE,
            border=_BORDER,
        )
        _style_cell(ws.cell(row=gt_row + 1, column=gt_col_label, value="Regular interest"), font=_BODY_FONT, border=_BORDER)
        _style_cell(
            ws.cell(row=gt_row + 1, column=gt_col_val, value=f"={regular_total_ref}"),
            font=_BODY_FONT,
            border=_BORDER,
            num_format=_NUM_FMT_REGULAR,
        )
        _style_cell(ws.cell(row=gt_row + 2, column=gt_col_label, value="Daily Interest"), font=_BODY_FONT, border=_BORDER)
        _style_cell(
            ws.cell(row=gt_row + 2, column=gt_col_val, value=f"={daily_total_ref}" if daily_total_ref else 0),
            font=_BODY_FONT,
            border=_BORDER,
            num_format=_NUM_FMT_REGULAR,
        )
        _style_cell(
            ws.cell(row=gt_row + 3, column=gt_col_val, value=f"=SUM({gt_val_letter}{gt_row + 1}:{gt_val_letter}{gt_row + 2})"),
            font=_BOLD_FONT,
            border=_BORDER,
            num_format=_NUM_FMT_REGULAR,
        )

        _autosize_sheet(ws)

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def build_pending_report_xlsx(items: list[Incentive]) -> bytes:
    """Builds the Pending Incentives Excel workbook grouped and merged by Company Name."""
    wb = Workbook()
    ws = wb.active
    ws.title = "Pending Incentives"

    pending_items = [
        item
        for item in items
        if item.stage not in {IncentiveStage.ACCOUNTS_PAID, IncentiveStage.MD_APPROVED, IncentiveStage.VERIFIER_DECLINED, IncentiveStage.PARTNER_DECLINED, IncentiveStage.MD_DECLINED, IncentiveStage.ACCOUNTS_DECLINED}
        and (item.state or "pending") not in {"paid", "declined"}
    ]

    headers = [
        "S.No",
        "Loan Date",
        "Month",
        "Client Name",
        "Company Name",
        "Recipient",
        "Type",
        "Loan Amount",
        "Incentive",
    ]
    for c_idx, title in enumerate(headers, start=1):
        cell = ws.cell(row=1, column=c_idx, value=title)
        _style_cell(
            cell,
            font=_NAVY_HEADER_FONT,
            fill=_FILL_NAVY,
            align=Alignment(horizontal="center", vertical="center"),
            border=_BORDER,
        )

    flat_rows: list[dict] = []
    for item in pending_items:
        is_daily = (item.incentive_type or "") == "Daily Int"
        rate_pct = _regular_rate_pct(item)
        month_label = _extract_month_name(item)
        loan_date_label = _format_dd_mm_yyyy(item.disbursed_date)
        sort_date_key = _sort_key_yyyy_mm_dd(item.disbursed_date)
        for alloc in _extract_allocations(item):
            principal = float(alloc.get("principal") or 0)
            if is_daily:
                daily_int = float(alloc.get("dailyInterest") or 0)
                days = float(alloc.get("noOfDays") or 0)
                reward = round(daily_int * days * (_daily_tier_rate(daily_int) / 100.0), 2)
            else:
                reward = round(principal * (rate_pct / 100.0), 2)
            company = str(alloc.get("company") or "—").strip().upper() or "—"
            flat_rows.append(
                {
                    "loan_date": loan_date_label,
                    "sort_date": sort_date_key,
                    "month": month_label,
                    "client_name": (item.client_name or "").upper(),
                    "company": company,
                    "recipient": item.recipient or "Member",
                    "type": item.incentive_type or "Fresh - Own",
                    "principal": round(principal, 2),
                    "reward": reward,
                }
            )

    flat_rows.sort(key=lambda r: (r["company"], r["sort_date"], r["client_name"]))

    row_idx = 2
    for sno, entry in enumerate(flat_rows, start=1):
        _style_cell(ws.cell(row=row_idx, column=1, value=sno), font=_BODY_FONT, align=Alignment(horizontal="center"), border=_BORDER)
        _style_cell(ws.cell(row=row_idx, column=2, value=entry["loan_date"]), font=_BODY_FONT, align=Alignment(horizontal="center"), border=_BORDER)
        _style_cell(ws.cell(row=row_idx, column=3, value=entry["month"]), font=_BODY_FONT, align=Alignment(horizontal="center"), border=_BORDER)
        _style_cell(ws.cell(row=row_idx, column=4, value=entry["client_name"]), font=_BODY_FONT, border=_BORDER)
        _style_cell(
            ws.cell(row=row_idx, column=5, value=entry["company"]),
            font=_BODY_FONT,
            align=Alignment(horizontal="center", vertical="center"),
            border=_BORDER,
        )
        _style_cell(ws.cell(row=row_idx, column=6, value=entry["recipient"]), font=_BODY_FONT, border=_BORDER)
        _style_cell(ws.cell(row=row_idx, column=7, value=entry["type"]), font=_BODY_FONT, border=_BORDER)
        _style_cell(ws.cell(row=row_idx, column=8, value=entry["principal"]), font=_BODY_FONT, border=_BORDER, num_format=_NUM_FMT_REGULAR)
        _style_cell(ws.cell(row=row_idx, column=9, value=entry["reward"]), font=_BODY_FONT, border=_BORDER, num_format=_NUM_FMT_REGULAR)
        row_idx += 1

    # Merge consecutive cells with matching Company Name in column E.
    if flat_rows:
        group_start = 2
        prev_company = flat_rows[0]["company"]
        for offset in range(1, len(flat_rows)):
            curr_row_num = 2 + offset
            curr_company = flat_rows[offset]["company"]
            if curr_company != prev_company:
                if curr_row_num - 1 > group_start:
                    ws.merge_cells(f"E{group_start}:E{curr_row_num - 1}")
                group_start = curr_row_num
                prev_company = curr_company
        last_data_row = 2 + len(flat_rows) - 1
        if last_data_row > group_start:
            ws.merge_cells(f"E{group_start}:E{last_data_row}")
    else:
        last_data_row = 1

    total_row = row_idx
    ws.merge_cells(f"A{total_row}:G{total_row}")
    for c_col in range(1, 10):
        cell = ws.cell(row=total_row, column=c_col)
        _style_cell(cell, font=_BOLD_FONT, fill=_FILL_GRAY, border=_BORDER)
    ws.cell(row=total_row, column=1, value="Total").alignment = Alignment(horizontal="center", vertical="center")
    if flat_rows:
        ws.cell(row=total_row, column=8, value=f"=SUM(H2:H{last_data_row})").number_format = _NUM_FMT_REGULAR
        ws.cell(row=total_row, column=9, value=f"=SUM(I2:I{last_data_row})").number_format = _NUM_FMT_REGULAR
    else:
        ws.cell(row=total_row, column=8, value=0).number_format = _NUM_FMT_REGULAR
        ws.cell(row=total_row, column=9, value=0).number_format = _NUM_FMT_REGULAR

    _autosize_sheet(ws)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
