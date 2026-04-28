import pandas as pd
import json
import os

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(BASE, "data")
MASTER = os.path.join(DATA, "RTS_Monitoring_EVN_Master_Sheet_dec2020.xlsx")

MONTHS = ["Dec_2019","Jan_2020","Feb_2020","Mar_2020","Apr_2020","May_2020",
          "Jun_2020","Jul_2020","Aug_2020","Sep_2020","Oct_2020","Nov_2020","Dec_2020"]

MONTH_LABELS = ["12/2019","01/2020","02/2020","03/2020","04/2020","05/2020",
                "06/2020","07/2020","08/2020","09/2020","10/2020","11/2020","12/2020"]

REGIONS = {'I':'EVNNPC','II':'EVNSPC','III':'EVNCPC','IV':'EVNHANOI','V':'EVNHCMC'}
REGION_NAMES = {'EVNNPC':'Miền Bắc','EVNSPC':'Miền Nam','EVNCPC':'Miền Trung',
                'EVNHANOI':'Hà Nội','EVNHCMC':'TP. Hồ Chí Minh'}

def safe_num(val):
    try:
        v = float(val)
        return 0 if pd.isna(v) else v
    except (ValueError, TypeError):
        return 0

def parse_sheet(sheet_name):
    df = pd.read_excel(MASTER, sheet_name=sheet_name, header=None)
    ncols = df.shape[1]
    nrows = df.shape[0]

    # Find region rows and total row
    region_rows = {}
    total_row = None
    province_rows = []

    for i in range(3, nrows):
        v = str(df.iloc[i, 0]).strip()
        if v in REGIONS:
            region_rows[v] = i
        elif v == 'Total' or (v == 'VI' and str(df.iloc[i, 1]).strip() == 'Total'):
            total_row = i
        else:
            try:
                int(v)
                pname = str(df.iloc[i, 2]).strip()
                if pname and pname != 'nan':
                    province_rows.append(i)
            except (ValueError, TypeError):
                pass

    if total_row is None:
        # Fallback: look for total in col 1
        for i in range(nrows-5, nrows):
            if str(df.iloc[i, 1]).strip().lower() == 'total':
                total_row = i
                break

    # Quantity section: starts at col 3
    # Structure: Ind_s(3), Ind_l(4), Com_s(5), Com_l(6), Adm_s(7), Adm_l(8), House(9), Total(10)
    # But some sheets have different total column positions

    # Find capacity section start from row 0 headers
    cap_start = None
    for c in range(3, ncols):
        v = str(df.iloc[0, c]).lower()
        if 'công suất' in v or 'capacity' in v:
            cap_start = c
            break

    if cap_start is None:
        cap_start = 11

    # Quantity total col is right before capacity start
    q_total_col = cap_start - 1

    # For generation data, work backwards from last column
    col_last = ncols - 1

    # Detect: last cols are cumul_mwh, cumul_kwh, monthly_mwh, monthly_kwh
    # But Dec_2019 has different: some cols share kWh=MWh
    # Strategy: find columns by checking header row 0
    gen_cols = {}
    for c in range(ncols):
        h = str(df.iloc[0, c]).lower()
        if 'lũy kế' in h or 'cumulative' in h:
            if 'mwh' in h:
                gen_cols['cumul_mwh'] = c
            elif 'kwh' in h:
                gen_cols['cumul_kwh'] = c
        elif 'sản lượng' in h or 'generated' in h:
            if 'mwh' in h:
                gen_cols['monthly_mwh'] = c
            elif 'kwh' in h:
                gen_cols['monthly_kwh'] = c

    # Fallback: if we only found kwh variants, check for mwh
    if 'monthly_mwh' not in gen_cols and 'monthly_kwh' in gen_cols:
        gen_cols['monthly_mwh'] = gen_cols['monthly_kwh'] + 1
    if 'cumul_mwh' not in gen_cols and 'cumul_kwh' in gen_cols:
        gen_cols['cumul_mwh'] = gen_cols['cumul_kwh'] + 1

    # If still not found, use last 4 cols
    if not gen_cols:
        gen_cols = {
            'monthly_kwh': ncols - 4,
            'monthly_mwh': ncols - 3,
            'cumul_kwh': ncols - 2,
            'cumul_mwh': ncols - 1,
        }

    # Capacity total columns: between capacity section and generation section
    gen_start = min(gen_cols.values())
    # Total capacity cols are typically the last 1-2 cols before generation
    c_total_kwp = gen_start - 2
    c_total_mwp = gen_start - 1

    def extract_row(row_idx):
        q = {
            'industrial_small': safe_num(df.iloc[row_idx, 3]),
            'industrial_large': safe_num(df.iloc[row_idx, 4]),
            'commercial_small': safe_num(df.iloc[row_idx, 5]),
            'commercial_large': safe_num(df.iloc[row_idx, 6]),
            'administrative_small': safe_num(df.iloc[row_idx, 7]),
            'administrative_large': safe_num(df.iloc[row_idx, 8]),
            'household': safe_num(df.iloc[row_idx, 9]),
        }
        # Compute total from parts, fallback to dedicated column
        q_total = safe_num(df.iloc[row_idx, q_total_col])
        if q_total == 0:
            q_total = sum(q.values())
        q['total'] = q_total

        cap = {
            'industrial_small': safe_num(df.iloc[row_idx, cap_start]),
            'industrial_large': safe_num(df.iloc[row_idx, cap_start+1]),
            'commercial_small': safe_num(df.iloc[row_idx, cap_start+2]),
            'commercial_large': safe_num(df.iloc[row_idx, cap_start+3]),
            'administrative_small': safe_num(df.iloc[row_idx, cap_start+4]),
            'administrative_large': safe_num(df.iloc[row_idx, cap_start+5]),
            'household': safe_num(df.iloc[row_idx, cap_start+6]),
        }

        # Always compute total from parts (more reliable than dedicated column)
        total_cap = sum(cap.values())
        # Cross-check with dedicated total column if available
        dedicated_total = safe_num(df.iloc[row_idx, c_total_kwp])
        if dedicated_total > total_cap * 0.9:
            total_cap = max(total_cap, dedicated_total)

        monthly_mwh = safe_num(df.iloc[row_idx, gen_cols.get('monthly_mwh', ncols-3)])
        # If monthly_mwh looks like kWh (very large), convert
        monthly_kwh = safe_num(df.iloc[row_idx, gen_cols.get('monthly_kwh', ncols-4)])
        if monthly_mwh > 1e6 and monthly_kwh > 1e6:
            monthly_mwh = monthly_kwh / 1000

        cumul_mwh = safe_num(df.iloc[row_idx, gen_cols.get('cumul_mwh', ncols-1)])
        cumul_kwh = safe_num(df.iloc[row_idx, gen_cols.get('cumul_kwh', ncols-2)])
        if cumul_mwh > 1e6 and cumul_kwh > 1e6:
            cumul_mwh = cumul_kwh / 1000

        data = {
            'quantity': q,
            'capacity_kwp': cap,
            'monthly_kwh': monthly_kwh,
            'monthly_mwh': monthly_mwh,
            'cumulative_kwh': cumul_kwh,
            'cumulative_mwh': cumul_mwh,
            'total_capacity_kwp': total_cap,
            'total_capacity_mwp': total_cap / 1000,
        }
        return data

    total_data = extract_row(total_row) if total_row else None

    regions = {}
    for roman, row_idx in region_rows.items():
        regions[REGIONS[roman]] = extract_row(row_idx)

    provinces = {}
    for row_idx in province_rows:
        name = str(df.iloc[row_idx, 2]).strip()
        utility = str(df.iloc[row_idx, 1]).strip()
        if name == 'nan' or not name:
            continue
        pd_data = extract_row(row_idx)
        pd_data['utility'] = utility
        for roman in ['V','IV','III','II','I']:
            if roman in region_rows and row_idx > region_rows[roman]:
                pd_data['region'] = REGIONS[roman]
                break
        provinces[name] = pd_data

    return {'total': total_data, 'regions': regions, 'provinces': provinces}


monthly_summary = []
all_province_data = {}
all_customer_type = []
prev_total_qty = 0
prev_total_cap = 0

for i, sheet in enumerate(MONTHS):
    print(f"Processing {sheet}...")
    try:
        data = parse_sheet(sheet)
    except Exception as e:
        print(f"  Error: {e}")
        import traceback; traceback.print_exc()
        continue

    t = data['total']
    if t is None:
        print(f"  No total row found, skipping")
        continue

    total_qty = t['quantity']['total']
    total_cap = t['total_capacity_kwp']

    new_qty = total_qty - prev_total_qty if i > 0 else 0
    new_cap = total_cap - prev_total_cap if i > 0 else 0

    monthly_summary.append({
        'month': MONTH_LABELS[i],
        'sheet': sheet,
        'total_systems': total_qty,
        'total_capacity_kwp': round(total_cap, 2),
        'total_capacity_mwp': round(total_cap / 1000, 2),
        'new_systems': max(0, new_qty),
        'new_capacity_kwp': round(max(0, new_cap), 2),
        'monthly_generation_mwh': round(t['monthly_mwh'], 3),
        'cumulative_generation_mwh': round(t['cumulative_mwh'], 3),
        'regions': {
            code: {
                'name': REGION_NAMES.get(code, code),
                'total_systems': data['regions'][code]['quantity']['total'],
                'total_capacity_kwp': round(data['regions'][code]['total_capacity_kwp'], 2),
                'monthly_mwh': round(data['regions'][code]['monthly_mwh'], 3),
                'cumulative_mwh': round(data['regions'][code]['cumulative_mwh'], 3),
            }
            for code in data['regions']
        }
    })

    ct = {
        'month': MONTH_LABELS[i],
        'quantity': {
            'industrial': t['quantity']['industrial_small'] + t['quantity']['industrial_large'],
            'commercial': t['quantity']['commercial_small'] + t['quantity']['commercial_large'],
            'administrative': t['quantity']['administrative_small'] + t['quantity']['administrative_large'],
            'household': t['quantity']['household'],
        },
        'capacity_kwp': {
            'industrial': round(t['capacity_kwp']['industrial_small'] + t['capacity_kwp']['industrial_large'], 2),
            'commercial': round(t['capacity_kwp']['commercial_small'] + t['capacity_kwp']['commercial_large'], 2),
            'administrative': round(t['capacity_kwp']['administrative_small'] + t['capacity_kwp']['administrative_large'], 2),
            'household': round(t['capacity_kwp']['household'], 2),
        },
    }
    all_customer_type.append(ct)

    for prov, pdata in data['provinces'].items():
        if prov not in all_province_data:
            all_province_data[prov] = {'name': prov, 'months': {}}
        all_province_data[prov]['months'][MONTH_LABELS[i]] = {
            'total_systems': pdata['quantity']['total'],
            'total_capacity_kwp': round(pdata['total_capacity_kwp'], 2),
            'monthly_mwh': round(pdata['monthly_mwh'], 3),
            'cumulative_mwh': round(pdata['cumulative_mwh'], 3),
            'region': pdata.get('region', ''),
            'utility': pdata.get('utility', ''),
        }

    prev_total_qty = total_qty
    prev_total_cap = total_cap

with open(os.path.join(DATA, "monthly_summary.json"), "w", encoding="utf-8") as f:
    json.dump(monthly_summary, f, ensure_ascii=False, indent=2)

with open(os.path.join(DATA, "province_data.json"), "w", encoding="utf-8") as f:
    json.dump(all_province_data, f, ensure_ascii=False, indent=2)

with open(os.path.join(DATA, "customer_type_data.json"), "w", encoding="utf-8") as f:
    json.dump(all_customer_type, f, ensure_ascii=False, indent=2)

print(f"\nDone!")
print(f"  monthly_summary.json: {len(monthly_summary)} months")
print(f"  province_data.json: {len(all_province_data)} provinces")
print(f"  customer_type_data.json: {len(all_customer_type)} months")

# Quick validation
for m in monthly_summary:
    print(f"  {m['month']}: {m['total_systems']} systems, {m['total_capacity_mwp']} MWp, gen={m['monthly_generation_mwh']} MWh")
