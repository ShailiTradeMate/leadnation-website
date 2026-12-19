"""Client-facing trade documents for the Trade Command Center: Quotation, Proforma
Invoice and Commercial Invoice (PDF + Word), built from the deal costing, the saved
exporter company profile and per-deal document details."""
import re
import uuid
import base64
import logging
from datetime import datetime, timezone, timedelta
from typing import Optional

from fastapi import APIRouter, Header, HTTPException, Response
from pydantic import BaseModel
from num2words import num2words

from fastapi import Depends
from core import db, require_admin
import duty_engine
from projects import _owner
from monetize import _has_subscription, _sync_status, _make_invoice, TX, DL
from pricing import resolve as pricing_resolve, get_config as pricing_config_doc
import trade_docs_render as render

router = APIRouter(prefix="/trade-docs")
CO = db.exporter_profiles
GR = db.doc_grants
TYPES = {"quotation": "Quotation", "proforma": "Proforma Invoice", "commercial": "Commercial Invoice",
         "packing": "Packing List"}
BLANK = "________________"
INDIA = "356"

COMPANY_KEYS = ["name", "tagline", "address", "city", "state", "pincode", "country", "phone", "email",
                "website", "iec", "gstin", "adCode", "gstMode", "lutArn", "bankName", "bankBranch",
                "accountName", "accountNo", "swift", "ifsc", "signatory", "designation",
                "certifications", "logoFileId", "swiftMode", "adCodeMode", "lutArnMode"]
DETAIL_KEYS = ["buyerContact", "buyerCompany", "buyerAddress", "buyerCity", "buyerState", "buyerCountry",
               "buyerPhone", "buyerEmail", "consignee", "notify", "description", "grade", "spec", "packing",
               "marks", "packages", "netWeight", "grossWeight", "hs8", "originState", "originDistrict",
               "portLoading", "portDischarge", "finalDestination", "preCarriage", "placeReceipt", "vessel",
               "containerNo", "paymentTerms", "leadTime", "validityDays", "tolerance", "partial",
               "transshipment", "samplePolicy", "inspection", "notes", "quotationNo", "docDate", "invoiceNo",
               "piNo", "buyerOrderNo", "buyerOrderDate", "exporterRef", "otherRef", "irn", "unitPrice",
               "showOptions", "showDutyNote", "claimRodtep", "awbNo", "awbNoMode", "packingListNo", "sealNo",
               "dimensions", "volumeCbm", "buyerGeid"]
ITEM_KEYS = ["description", "hs", "qty", "unit", "unitPrice", "packages", "marks", "netWeight", "grossWeight"]
MAX_ITEMS = 25
UNIT_LABEL = {"unit": "PCS", "kg": "KG", "mt": "MT", "ton": "TON", "lb": "LB", "qtl": "QTL", "ltr": "LTR",
              "cbm": "CBM", "dozen": "DOZ", "carton": "CTN", "box": "BOX", "bag": "BAG", "pallet": "PLT",
              "fcl20": "x 20' FCL", "fcl40": "x 40' FCL"}
ORIGIN_TERMS = ("EXW", "FCA", "FAS", "FOB")


def _now():
    return datetime.now(timezone.utc)


def _f(v):
    try:
        return float(v or 0)
    except Exception:
        return 0.0


def _fy(dt):
    y = dt.year if dt.month >= 4 else dt.year - 1
    return f"{y % 100:02d}-{(y + 1) % 100:02d}"


def _money(v, dp=2):
    return f"{v:,.{dp}f}"


def _qty(v):
    return f"{int(v):,}" if float(v).is_integer() else f"{v:,.2f}"


def _words(amount, cur):
    whole = int(amount)
    cents = int(round((amount - whole) * 100))
    return f"{cur} {num2words(whole, lang='en').title()} and {cents:02d}/100 Only"


def _user(authorization, session):
    owner, otype = _owner(authorization, session)
    if otype != "uid":
        raise HTTPException(401, "Sign in to download documents")
    return owner


def _who(authorization, session):
    owner, otype = _owner(authorization, session)
    return owner, otype


async def _company(owner, otype="uid"):
    doc = await CO.find_one({"_id": owner}) or {}
    if doc and doc.get("ownerType", "uid") != otype:
        raise HTTPException(404, "Not found")
    c = {k: doc.get(k, "") for k in COMPANY_KEYS}
    if otype == "uid":
        prof = await db.profiles.find_one({"uid": owner}) or {}
        acct = await db.do_users_cache.find_one({"_id": owner}) or {}
        cd = prof.get("company_details") or {}
        auto = {"name": cd.get("company_name") or prof.get("name"), "tagline": cd.get("description"),
                "website": cd.get("website"), "email": prof.get("email") or acct.get("email"),
                "phone": prof.get("mobile") or acct.get("mobile") or acct.get("mobile_number"),
                "city": prof.get("city"), "state": prof.get("state"), "country": prof.get("country"),
                "signatory": acct.get("full_name")}
        for k, v in auto.items():
            if not c[k] and v:
                c[k] = str(v)[:600].strip()
    c["country"] = c["country"] or "India"
    c["gstMode"] = c["gstMode"] or "LUT"
    return c


async def _project(pid, owner, otype="uid"):
    p = await db.trade_projects.find_one({"_id": pid, "owner": owner})
    if not p or p.get("ownerType", otype) != otype:
        raise HTTPException(404, "Project not found")
    return p


def _details(p):
    saved = p.get("docDetails") or {}
    now = _now()
    tag = p["id"][:4].upper()
    dest = duty_engine.NAME_BY_CODE.get(p.get("importer"), "")
    defaults = {
        "buyerCompany": p.get("buyer") or "", "buyerCountry": dest,
        "description": p.get("product") or (p.get("lastQuote") or {}).get("description") or "",
        "hs8": p.get("hs") or (p.get("lastQuote") or {}).get("hsCode") or "",
        "packing": "Export standard packing as per buyer's requirement",
        "portDischarge": p.get("destinationPort") or "", "finalDestination": dest,
        "portLoading": p.get("loadingPort") or "",
        "preCarriage": "By Road",
        "paymentTerms": p.get("paymentMethod") or "30% advance by T/T, balance 70% against copy of Bill of Lading",
        "leadTime": "20-25 days from receipt of advance payment or workable L/C",
        "validityDays": "15", "tolerance": "10", "partial": "Allowed", "transshipment": "Allowed",
        "samplePolicy": "Free samples on request; courier freight to buyer's account",
        "inspection": "Third-party inspection (SGS / Bureau Veritas / Intertek) welcome at buyer's cost",
        "quotationNo": f"QTN/{_fy(now)}/{tag}", "piNo": f"PI/{_fy(now)}/{tag}",
        "packingListNo": f"PL/{_fy(now)}/{tag}",
        "docDate": now.strftime("%d %b %Y"),
        "showOptions": True, "showDutyNote": True, "claimRodtep": False,
    }
    qty, unit = _f(p.get("quantity")), p.get("unit") or "unit"
    if qty > 0:
        kinds = {"bag": "bags", "carton": "cartons", "box": "boxes", "pallet": "pallets", "fcl20": "x 20' FCL", "fcl40": "x 40' FCL"}
        weights = {"kg": "KG", "mt": "MT", "ton": "TON", "lb": "LB", "qtl": "QTL"}
        if unit in kinds:
            defaults["packages"] = f"{_qty(qty)} {kinds[unit]}"
        if unit in weights:
            defaults["netWeight"] = f"{_qty(qty)} {weights[unit]}"
        if unit == "cbm":
            defaults["volumeCbm"] = _qty(qty)
    load = p.get("containerLoad") if isinstance(p.get("containerLoad"), dict) else {}
    loaded = [x for x in (load.get("products") or []) if isinstance(x, dict)][:MAX_ITEMS]
    if loaded:
        first = loaded[0]
        if first.get("hs") and not defaults["hs8"]:
            defaults["hs8"] = str(first["hs"])
        defaults.update({k: v for k, v in {
            "packages": str(first.get("packages") or ""), "dimensions": str(first.get("dims") or ""),
            "grossWeight": f"{_qty(_f(first.get('weightKg')))} KG" if _f(first.get("weightKg")) > 0 else "",
            "volumeCbm": _qty(_f(load.get("totalCbm"))) if _f(load.get("totalCbm")) > 0 else "",
        }.items() if v})
    d = {k: "" for k in DETAIL_KEYS}
    d.update(defaults)
    for k in DETAIL_KEYS:
        v = saved.get(k)
        if v not in (None, ""):
            d[k] = v
    plan_hs = {str(x.get("name") or "").strip().lower(): str(x.get("hs") or "") for x in loaded if x.get("name")}
    d["items"] = _clean_items([
        {**it, "hs": it.get("hs") or plan_hs.get(str(it.get("description") or "").strip().lower(), "")}
        for it in saved["items"] if isinstance(it, dict)] if isinstance(saved.get("items"), list) else [
        {"description": x.get("name") or f"Product {i + 2}", "hs": x.get("hs"), "qty": x.get("qty"), "unit": x.get("unit"),
         "packages": x.get("packages"),
         "grossWeight": f"{_qty(_f(x.get('weightKg')))} KG" if _f(x.get("weightKg")) > 0 else ""}
        for i, x in enumerate(loaded[1:])])
    return d


def _clean_items(items):
    out = []
    for it in (items if isinstance(items, list) else [])[:MAX_ITEMS]:
        if isinstance(it, dict):
            out.append({k: str(it.get(k) or "")[:600].strip() for k in ITEM_KEYS})
    return out


def _item_amount(it):
    return round(_f(it["qty"]) * _f(it["unitPrice"]), 2)


def _sum_text(values):
    """Adds free-text weights / package counts when they share a unit ("100 kg" + "50 kg"), else lists them."""
    vals = [str(v).strip() for v in values if str(v or "").strip()]
    if len(vals) < 2:
        return vals[0] if vals else ""
    parts = [re.fullmatch(r"([\d,]*\.?\d+)\s*(.*)", v) for v in vals]
    if all(parts) and len({m.group(2).lower() for m in parts}) == 1:
        total = sum(float(m.group(1).replace(",", "")) for m in parts)
        return f"{_qty(total)} {parts[0].group(2)}".strip()
    return " + ".join(vals)


def _pricing(p, d):
    c = p.get("costs") or {}
    qty = _f(p.get("quantity")) or 1
    m = _f(p.get("marginPct"))
    exw = _f(c.get("exw")) + _f(c.get("packing"))
    fob = exw + _f(c.get("inland")) + _f(c.get("thc")) + _f(c.get("customsDocs"))
    cfr = fob + _f(c.get("freight"))
    cif = cfr + _f(c.get("insurance"))
    bases = {"EXW": exw, "FCA": fob, "FAS": fob, "FOB": fob, "CFR": cfr, "CPT": cfr,
             "CIF": cif, "CIP": cif, "DAP": cif, "DPU": cif, "DDP": cif}
    term = (p.get("incoterm") or "FOB").upper()
    base = bases.get(term, fob)
    dp = 2 if base * (1 + m / 100) >= 1 else 4
    unit = _f(d.get("unitPrice")) or round(base * (1 + m / 100), dp)
    extra = round(sum(_item_amount(it) for it in d.get("items") or []), 2)
    main_total = round(unit * qty, 2)
    total = round(main_total + extra, 2)
    ratio = unit / base if base > 0 else 1 + m / 100
    fob_value = round((fob * ratio * qty if term not in ORIGIN_TERMS else main_total) + extra, 2)
    ins_t = round(_f(c.get("insurance")) * ratio * qty, 2) if term in ("CIF", "CIP", "DAP", "DPU", "DDP") else 0.0
    freight_t = round(total - fob_value - ins_t, 2)
    options = [{"term": t, "unit": unit if t == term else round(bases[t] * ratio, dp)}
               for t in ("EXW", "FOB", "CFR", "CIF") if bases[t] > 0]
    return {"term": term, "qty": qty, "unit": unit, "dp": dp, "total": total, "mainTotal": main_total, "freight": freight_t,
            "insurance": ins_t, "fobValue": fob_value, "options": options,
            "currency": (p.get("transactionCurrency") or "USD").upper(),
            "uom": UNIT_LABEL.get(p.get("unit") or "unit", (p.get("unit") or "unit").upper())}


def _missing(dtype, p, c, d, pr):
    india = p.get("exporter") == INDIA
    out = []

    def need(scope, key, label, ok=None):
        val = (c if scope == "company" else d).get(key)
        if not (ok if ok is not None else str(val or "").strip()):
            out.append({"scope": scope, "key": key, "label": label})

    if pr["unit"] <= 0 and dtype != "packing":
        out.append({"scope": "costing", "key": "costs", "label": "Complete your costing (price is zero)"})
    need("company", "name", "Your company name")
    need("company", "address", "Your company address")
    need("company", "email", "Your email or phone", ok=bool(c.get("email") or c.get("phone")))
    need("details", "buyerCompany", "Buyer company name")
    if pr["term"] in ("FCA", "FAS", "FOB"):
        need("details", "portLoading", "Port of loading (named place for your Incoterm)")
    elif pr["term"] != "EXW":
        need("details", "portDischarge", "Port of discharge (named place for your Incoterm)")
    for i, it in enumerate(d.get("items") or []):
        n = i + 2

        def need_item(field, label, ok=None):
            if not (ok if ok is not None else it[field]):
                out.append({"scope": "items", "key": f"{i}-{field}", "label": f"Product {n}: {label}"})

        need_item("description", "description of goods")
        need_item("qty", "quantity", ok=_f(it["qty"]) > 0)
        if dtype != "packing":
            need_item("unitPrice", "price per unit", ok=_f(it["unitPrice"]) > 0)
        if dtype in ("commercial", "packing"):
            need_item("packages", "number & kind of packages")
            need_item("netWeight", "net weight")
            need_item("grossWeight", "gross weight")
    have = {m["key"] for m in out}
    if dtype in ("proforma", "commercial", "packing"):
        need("details", "buyerAddress", "Buyer address")
        if "portLoading" not in have:
            need("details", "portLoading", "Port of loading")
        if "portDischarge" not in have:
            need("details", "portDischarge", "Port of discharge")
        if dtype != "packing":
            need("company", "bankName", "Bank name")
            need("company", "accountNo", "Bank account number")
        need("company", "signatory", "Authorised signatory name")
        if india:
            need("company", "iec", "IEC number")
    if dtype in ("commercial", "packing"):
        inv = str(d.get("invoiceNo") or "").strip()
        need("details", "invoiceNo", "Invoice number (max 16 characters: letters, numbers, - and /)",
             ok=bool(re.fullmatch(r"[A-Za-z0-9/\-]{1,16}", inv)))
        need("details", "packages", "Number & kind of packages")
        need("details", "netWeight", "Net weight")
        need("details", "grossWeight", "Gross weight")
        if india and dtype == "commercial":
            need("company", "gstin", "GSTIN")
            need("details", "hs8", "8-digit ITC-HS code",
                 ok=len(re.sub(r"\D", "", str(d.get("hs8") or ""))) >= 8)
    return out


def _opt(src, key):
    """Optional field: (print it?, text). Empty + 'remove' drops the line, otherwise a blank to fill by hand."""
    val = str(src.get(key) or "").strip()
    if val:
        return True, val
    return (False, "") if src.get(key + "Mode") == "remove" else (True, BLANK)


def _warnings(dtype, p, c, d):
    """Optional fields left empty that banks / customs normally expect on this document."""
    india = p.get("exporter") == INDIA
    out = []

    def warn(key, label):
        if not str(c.get(key) or "").strip():
            out.append({"scope": "company", "key": key, "label": label,
                        "mode": "remove" if c.get(key + "Mode") == "remove" else "blank"})

    if dtype in ("proforma", "commercial"):
        warn("swift", "SWIFT code")
    if dtype == "commercial" and india:
        warn("adCode", "AD code (bank)")
        if c.get("gstMode") == "LUT":
            warn("lutArn", "LUT ARN number")
    return out


# ---------------- Document model (render-agnostic blocks) ----------------
def _exporter_lines(c, india):
    loc = ", ".join(x for x in [c["city"], f"{c['state']} {c['pincode']}".strip()] if x)
    contact = " | ".join(x for x in [f"Tel: {c['phone']}" if c["phone"] else "", c["email"], c["website"]] if x)
    ids = " | ".join(x for x in [f"IEC: {c['iec']}" if c["iec"] else "",
                                 f"GSTIN: {c['gstin']}" if c["gstin"] else ""] if x)
    return [x for x in [c["address"], loc, contact, ids] if x]


def _buyer_lines(d):
    loc = ", ".join(x for x in [d["buyerCity"], d["buyerState"], d["buyerCountry"]] if x)
    contact = " | ".join(x for x in [f"Tel: {d['buyerPhone']}" if d["buyerPhone"] else "", d["buyerEmail"]] if x)
    return [x for x in [d["buyerCompany"], f"Attn: {d['buyerContact']}" if d["buyerContact"] else "",
                        d["buyerAddress"], loc, contact] if x]


def _named_place(pr, c, d):
    if pr["term"] == "EXW":
        place = d["placeReceipt"] or "Seller's premises"
    elif pr["term"] in ORIGIN_TERMS:
        place = d["portLoading"]
    else:
        place = d["portDischarge"] or d["finalDestination"]
    return f"{pr['term']} {place}".strip() + " (Incoterms® 2020)"


def _goods_desc(d):
    parts = [d["description"]]
    if d["grade"]:
        parts.append(f"Grade / Size: {d['grade']}")
    if d["spec"]:
        parts.append(f"Specification: {d['spec']}")
    if d["packing"]:
        parts.append(f"Packing: {d['packing']}")
    return "\n".join(x for x in parts if x)


def _item_qty(it, pr):
    return f"{_qty(_f(it['qty']))} {it['unit'] or pr['uom']}".strip()


def _item_price(it, pr):
    u = _f(it["unitPrice"])
    return _money(u, 2 if u >= 1 else 4)


def _foot(pr):
    cur = pr["currency"]
    foot = []
    if pr["freight"] or pr["insurance"]:
        foot.append(("FOB value", f"{cur} {_money(pr['fobValue'])}", False))
        if pr["freight"]:
            foot.append(("Freight", f"{cur} {_money(pr['freight'])}", False))
        if pr["insurance"]:
            foot.append(("Insurance", f"{cur} {_money(pr['insurance'])}", False))
    foot.append((f"TOTAL {pr['term']} VALUE", f"{cur} {_money(pr['total'])}", True))
    return foot


def _bank_lines(c, india, blanks=True, ad_blank=True):
    swift = _opt(c, "swift")[1] if blanks else c["swift"]
    ad = _opt(c, "adCode")[1] if blanks and ad_blank else c["adCode"]
    rows = [("Beneficiary", c["accountName"] or c["name"]), ("Bank", c["bankName"]), ("Branch", c["bankBranch"]),
            ("Account No.", c["accountNo"]), ("SWIFT", swift), ("IFSC", c["ifsc"] if india else ""),
            ("AD Code", ad if india else "")]
    return [f"{k}: {v}" for k, v in rows if v]


def build_blocks(dtype, p, c, d, pr, logo=None):
    india = p.get("exporter") == INDIA
    cur = pr["currency"]
    origin = duty_engine.NAME_BY_CODE.get(p.get("exporter"), "")
    dest = d["finalDestination"] or duty_engine.NAME_BY_CODE.get(p.get("importer"), "")
    incoterm = _named_place(pr, c, d)
    unit_txt = f"{cur} {_money(pr['unit'], pr['dp'])}"
    qty_txt = f"{_qty(pr['qty'])} {pr['uom']}"
    try:
        valid = (datetime.strptime(d["docDate"], "%d %b %Y") + timedelta(days=int(_f(d["validityDays"]) or 15))).strftime("%d %b %Y")
    except Exception:
        valid = f"{d['validityDays']} days from date of issue"
    sign = {"t": "sign", "company": c["name"], "signatory": c["signatory"], "designation": c["designation"]}

    if dtype == "quotation":
        blocks = [
            {"t": "letterhead", "name": c["name"], "tagline": c["tagline"], "lines": _exporter_lines(c, india),
             "logo": logo, "title": "QUOTATION",
             "meta": [("Quotation No.", d["quotationNo"]), ("Date", d["docDate"]), ("Valid until", valid)]},
            {"t": "grid", "cells": [
                {"l": "QUOTATION TO", "v": "\n".join(_buyer_lines(d)), "w": .5},
                {"l": "OFFER SUMMARY", "w": .5, "v": "\n".join(x for x in [
                    f"Country of origin: {origin}", f"Price basis: {incoterm}",
                    f"Port of loading: {d['portLoading']}" if d["portLoading"] else "",
                    f"Port of discharge: {d['portDischarge']}" if d["portDischarge"] else "",
                    f"Shipment: {p.get('shipmentMode') or ''}".strip(": "),
                    f"Delivery: {d['leadTime']}"] if x)}]},
            {"t": "table",
             "cols": [("Description of goods", .46, "L"), ("HS Code", .12, "C"), ("Quantity", .14, "R"),
                      (f"Unit price ({cur})", .13, "R"), (f"Amount ({cur})", .15, "R")],
             "rows": [[_goods_desc(d), d["hs8"], qty_txt, _money(pr["unit"], pr["dp"]), _money(pr["mainTotal"])]]
             + [[it["description"], it["hs"], _item_qty(it, pr), _item_price(it, pr), _money(_item_amount(it))]
                for it in d["items"]],
             "foot": _foot(pr), "words": _words(pr["total"], cur)},
        ]
        if d["showOptions"] and len(pr["options"]) > 1:
            blocks.append({"t": "table", "title": f"Your price options (per {pr['uom']}) - choose the terms that suit you",
                           "cols": [(o["term"], 1 / len(pr["options"]), "C") for o in pr["options"]],
                           "rows": [[f"{cur} {_money(o['unit'], pr['dp'])}" for o in pr["options"]]], "foot": []})
        terms = [
            f"Price basis: {incoterm}. Prices in {cur}.",
            f"Payment: {d['paymentTerms']}.",
            f"Delivery: {d['leadTime']}.",
            f"Packing: {d['packing']}." if d["packing"] else "",
            f"Offer validity: until {valid}.",
            f"Quantity / value tolerance: +/- {d['tolerance']}%. Partial shipment: {d['partial']}. Transshipment: {d['transshipment']}.",
            f"Inspection: {d['inspection']}." if d["inspection"] else "",
            f"Samples: {d['samplePolicy']}." if d["samplePolicy"] else "",
            "Documents provided: Commercial Invoice, Packing List, Bill of Lading / Air Waybill, Certificate of Origin"
            " and any product certificates agreed in writing.",
            d["notes"],
        ]
        blocks.append({"t": "text", "title": "Commercial terms", "numbered": True, "lines": [x for x in terms if x]})
        q = p.get("lastQuote") or {}
        rate = (q.get("destination") or {}).get("dutyRate")
        extra = []
        if c["certifications"]:
            extra.append(f"Certifications & registrations: {c['certifications']}")
        if d["showDutyNote"] and rate is not None:
            fta = " (preferential / FTA rate)" if (q.get("destination") or {}).get("fta") else ""
            extra.append(f"For your planning: indicative import duty in {duty_engine.NAME_BY_CODE.get(p.get('importer'), dest)}"
                         f" for HS {q.get('hsCode', '')} is {rate}%{fta}. Source: World Bank WITS. Please confirm with your customs broker.")
        if extra:
            blocks.append({"t": "text", "title": "Why buy from us", "lines": extra})
        bank = _bank_lines(c, india, blanks=False)
        if c["bankName"] and c["accountNo"]:
            blocks.append({"t": "text", "title": "Bank details", "lines": [" | ".join(bank)]})
        sign["left"] = ["We are confident our quality and price will meet your requirement.",
                        "We look forward to your order confirmation."]
        blocks.append(sign)
        return blocks

    if dtype == "packing":
        return _packing_blocks(p, c, d, pr, logo, india, origin, dest, incoterm, qty_txt, sign)
    pro = dtype == "proforma"
    number = d["piNo"] if pro else d["invoiceNo"]
    ad = _opt(c, "adCode")[1] if not pro else c["adCode"]
    ids = "\n".join(x for x in [f"IEC: {c['iec']}" if c["iec"] else "", f"GSTIN: {c['gstin']}" if c["gstin"] else "",
                                f"AD Code: {ad}" if ad and india else "", d["otherRef"]] if x)
    awb_show, awb = (False, "") if pro else _opt(d, "awbNo")
    order = d["buyerOrderNo"] + (f"    Date: {d['buyerOrderDate']}" if d["buyerOrderDate"] else "")
    blocks = [
        {"t": "title", "text": "PROFORMA INVOICE" if pro else "COMMERCIAL INVOICE", "logo": logo},
        {"t": "grid", "cells": [
            {"l": "EXPORTER", "v": "\n".join([c["name"]] + _exporter_lines(c, india)[:3]), "w": .5, "b0": True},
            {"l": "INVOICE NO. & DATE", "v": f"{number}\n{d['docDate']}", "w": .25},
            {"l": "EXPORTER'S REF.", "v": d["exporterRef"], "w": .25}]},
        {"t": "grid", "cells": [
            {"l": "CONSIGNEE", "v": d["consignee"] or "\n".join(_buyer_lines(d)), "w": .5},
            {"l": "BUYER'S ORDER NO. & DATE", "v": order, "w": .25},
            {"l": "OTHER REFERENCE(S)", "v": ids, "w": .25}]},
        {"t": "grid", "cells": [
            {"l": "BUYER (IF OTHER THAN CONSIGNEE)", "v": "\n".join(_buyer_lines(d)) if d["consignee"] else "Same as consignee", "w": .5},
            {"l": "NOTIFY PARTY", "v": d["notify"] or "Same as consignee", "w": .5}]},
        {"t": "grid", "cells": [
            {"l": "PRE-CARRIAGE BY", "v": d["preCarriage"], "w": .25},
            {"l": "PLACE OF RECEIPT BY PRE-CARRIER", "v": d["placeReceipt"], "w": .25},
            {"l": "COUNTRY OF ORIGIN OF GOODS", "v": origin, "w": .25},
            {"l": "COUNTRY OF FINAL DESTINATION", "v": dest, "w": .25}]},
        {"t": "grid", "cells": [
            {"l": "VESSEL / FLIGHT NO.", "v": d["vessel"], "w": .25},
            {"l": "PORT OF LOADING", "v": d["portLoading"], "w": .25}]
            + ([{"l": "AWB / BL NO.", "v": d["awbNo"], "w": .2}] if awb_show else [])
            + [{"l": "TERMS OF DELIVERY", "v": incoterm, "w": .3 if awb_show else .5}]},
        {"t": "grid", "cells": [
            {"l": "PORT OF DISCHARGE", "v": d["portDischarge"], "w": .25},
            {"l": "FINAL DESTINATION", "v": dest, "w": .25},
            {"l": "TERMS OF PAYMENT", "v": d["paymentTerms"], "w": .5}]},
        {"t": "table",
         "cols": [("Marks & Nos. / Container No.", .15, "L"), ("No. & kind of pkgs.", .14, "L"),
                  ("Description of goods", .29, "L"), ("HS Code", .1, "C"), ("Quantity", .11, "R"),
                  (f"Rate ({cur})", .09, "R"), (f"Amount ({cur})", .12, "R")],
         "rows": [["\n".join(x for x in [d["marks"], d["containerNo"]] if x), d["packages"], _goods_desc(d), d["hs8"],
                   qty_txt, _money(pr["unit"], pr["dp"]), _money(pr["mainTotal"])]]
         + [[it["marks"], it["packages"], it["description"], it["hs"], _item_qty(it, pr), _item_price(it, pr),
             _money(_item_amount(it))] for it in d["items"]],
         "foot": _foot(pr), "words": _words(pr["total"], cur)},
    ]
    net, gross = _totals(d)[1:]
    weights = " | ".join(x for x in [f"Net weight: {net}" if net else "", f"Gross weight: {gross}" if gross else ""] if x)
    if pro:
        lines = [x for x in [
            weights,
            f"Variation allowed in quantity and value: +/- {d['tolerance']}%. Partial shipment: {d['partial']}. Transshipment: {d['transshipment']}.",
            f"Delivery: {d['leadTime']}.",
            f"This proforma invoice is valid until {valid}.",
            "All bank charges outside the exporter's country are for the buyer's account.",
            d["inspection"] and f"Inspection: {d['inspection']}.", d["notes"]] if x]
        blocks.append({"t": "text", "title": "Terms", "lines": lines})
    else:
        lines = [weights] if weights else []
        if india:
            if d["originState"] or d["originDistrict"]:
                lines.append("State / district of origin: " + ", ".join(x for x in [d["originDistrict"], d["originState"]] if x))
            if c["gstMode"] == "IGST":
                lines.append("SUPPLY MEANT FOR EXPORT ON PAYMENT OF INTEGRATED TAX.")
            else:
                lines.append("SUPPLY MEANT FOR EXPORT UNDER BOND OR LETTER OF UNDERTAKING WITHOUT PAYMENT OF INTEGRATED TAX."
                             + (f" LUT ARN: {_opt(c, 'lutArn')[1]}" if _opt(c, "lutArn")[0] else ""))
            if d["irn"]:
                lines.append(f"IRN: {d['irn']}")
            if d["claimRodtep"]:
                lines.append("We intend to claim rewards under the Remission of Duties and Taxes on Exported Products (RoDTEP) scheme.")
        if d["notes"]:
            lines.append(d["notes"])
        if lines:
            blocks.append({"t": "text", "title": "Shipment particulars & declarations", "lines": lines})
    bank = _bank_lines(c, india, ad_blank=not pro)
    if bank:
        blocks.append({"t": "text", "title": "Bank details for remittance", "lines": [" | ".join(bank)]})
    sign["left"] = ["Declaration:", "We declare that this invoice shows the actual price of the goods described",
                    "and that all particulars are true and correct."]
    blocks.append(sign)
    return blocks


def _totals(d):
    lines = [d] + d["items"]
    return tuple(_sum_text([x[k] for x in lines]) for k in ("packages", "netWeight", "grossWeight"))


def _packing_blocks(p, c, d, pr, logo, india, origin, dest, incoterm, qty_txt, sign):
    ids = "\n".join(x for x in [f"IEC: {c['iec']}" if c["iec"] else "", f"GSTIN: {c['gstin']}" if c["gstin"] else "",
                                d["otherRef"]] if x)
    order = d["buyerOrderNo"] + (f"    Date: {d['buyerOrderDate']}" if d["buyerOrderDate"] else "")
    blocks = [
        {"t": "title", "text": "PACKING LIST", "logo": logo},
        {"t": "grid", "cells": [
            {"l": "EXPORTER", "v": "\n".join([c["name"]] + _exporter_lines(c, india)[:3]), "w": .5},
            {"l": "PACKING LIST NO. & DATE", "v": f"{d['packingListNo']}\n{d['docDate']}", "w": .25},
            {"l": "INVOICE NO. & DATE", "v": f"{d['invoiceNo']}\n{d['docDate']}", "w": .25}]},
        {"t": "grid", "cells": [
            {"l": "CONSIGNEE", "v": d["consignee"] or "\n".join(_buyer_lines(d)), "w": .5},
            {"l": "BUYER'S ORDER NO. & DATE", "v": order, "w": .25},
            {"l": "OTHER REFERENCE(S)", "v": ids, "w": .25}]},
        {"t": "grid", "cells": [
            {"l": "BUYER (IF OTHER THAN CONSIGNEE)", "v": "\n".join(_buyer_lines(d)) if d["consignee"] else "Same as consignee", "w": .5},
            {"l": "NOTIFY PARTY", "v": d["notify"] or "Same as consignee", "w": .5}]},
        {"t": "grid", "cells": [
            {"l": "PRE-CARRIAGE BY", "v": d["preCarriage"], "w": .25},
            {"l": "PLACE OF RECEIPT BY PRE-CARRIER", "v": d["placeReceipt"], "w": .25},
            {"l": "COUNTRY OF ORIGIN OF GOODS", "v": origin, "w": .25},
            {"l": "COUNTRY OF FINAL DESTINATION", "v": dest, "w": .25}]},
        {"t": "grid", "cells": [
            {"l": "VESSEL / FLIGHT NO.", "v": d["vessel"], "w": .25},
            {"l": "PORT OF LOADING", "v": d["portLoading"], "w": .25},
            {"l": "PORT OF DISCHARGE", "v": d["portDischarge"], "w": .25},
            {"l": "TERMS OF DELIVERY", "v": incoterm, "w": .25}]},
        {"t": "grid", "cells": [
            {"l": "CONTAINER NO.", "v": d["containerNo"], "w": .25},
            {"l": "SEAL NO.", "v": d["sealNo"], "w": .25},
            {"l": "PACKAGE DIMENSIONS (L x W x H)", "v": d["dimensions"], "w": .25},
            {"l": "TOTAL VOLUME (CBM)", "v": d["volumeCbm"], "w": .25}]},
        {"t": "table",
         "cols": [("Marks & Nos.", .14, "L"), ("No. & kind of pkgs.", .15, "L"), ("Description of goods", .29, "L"),
                  ("HS Code", .1, "C"), ("Quantity", .1, "R"), ("Net weight", .11, "R"), ("Gross weight", .11, "R")],
         "rows": [[d["marks"], d["packages"], _goods_desc(d), d["hs8"], qty_txt, d["netWeight"], d["grossWeight"]]]
         + [[it["marks"], it["packages"], it["description"], it["hs"], _item_qty(it, pr), it["netWeight"],
             it["grossWeight"]] for it in d["items"]],
         "foot": []},
        {"t": "text", "title": "Totals", "lines": [
            "Total packages: {}   |   Total net weight: {}   |   Total gross weight: {}".format(*_totals(d))
            + (f"   |   Total volume: {d['volumeCbm']} CBM" if d["volumeCbm"] else "")]
            + ([d["notes"]] if d["notes"] else [])},
    ]
    sign["left"] = ["Declaration:", "We certify that the goods are packed as described above and that the",
                    "particulars match the commercial invoice for this shipment."]
    blocks.append(sign)
    return blocks


def _cover(c, d, pr, valid_hint):
    return (f"Dear {d['buyerContact'] or 'Sir / Madam'},\n\n"
            f"Thank you for your enquiry. Please find attached our quotation {d['quotationNo']} for {d['description']}.\n\n"
            f"Price: {pr['currency']} {_money(pr['unit'], pr['dp'])} per {pr['uom']}, {_named_place(pr, c, d)}\n"
            f"Quantity: {_qty(pr['qty'])} {pr['uom']}  |  Total: {pr['currency']} {_money(pr['total'])}\n"
            f"Payment: {d['paymentTerms']}\nDelivery: {d['leadTime']}\nOffer valid for {valid_hint} days.\n\n"
            "We can arrange samples and will hold this price until the validity date. "
            "Please share your confirmation so we can issue the proforma invoice.\n\n"
            f"Best regards,\n{c['signatory'] or ''}\n{c['name']}\n{c['phone']}").strip()


async def _logo(c):
    if not c.get("logoFileId"):
        return None
    try:
        import asyncio
        from storage import get_provider, FILES
        rec = await FILES.find_one({"_id": c["logoFileId"], "is_deleted": False})
        if not rec:
            return None
        data, _ct = await asyncio.to_thread(get_provider().get, rec["storage_path"])
        return data
    except Exception as exc:
        logging.info("Logo fetch skipped: %s", exc)
        return None


async def _access(owner, pid, region, signed_in):
    sub = signed_in and await _has_subscription(owner)
    grant = signed_in and await GR.find_one({"_id": f"{owner}:{pid}:quotation"})
    cfg = await pricing_config_doc()
    free = (cfg.get("settings", {}).get("freeFirstDownload", True)
            and await GR.count_documents({"owner": owner, "type": "quotation"}) == 0)
    amount, currency = await pricing_resolve("download", "IN" if (region or "").upper() == "IN" else "INTL")
    return {"signedIn": signed_in, "hasSubscription": bool(sub),
            "quotation": {"unlocked": bool(sub or grant), "freeAvailable": bool(free and not (sub or grant)),
                          "price": amount, "currency": currency},
            "proforma": {"unlocked": bool(sub), "needsPlan": not sub},
            "commercial": {"unlocked": bool(sub), "needsPlan": not sub},
            "packing": {"unlocked": bool(sub), "needsPlan": not sub}}


# ---------------- API ----------------
class CompanyIn(BaseModel):
    data: dict


@router.get("/company")
async def get_company(authorization: Optional[str] = Header(default=None),
                      x_trade_session: Optional[str] = Header(default=None)):
    owner, otype = _owner(authorization, x_trade_session)
    return {"company": await _company(owner, otype)}


@router.put("/company")
async def put_company(body: CompanyIn, authorization: Optional[str] = Header(default=None),
                      x_trade_session: Optional[str] = Header(default=None)):
    owner, otype = _owner(authorization, x_trade_session)
    await _company(owner, otype)
    patch = {k: str(v)[:600].strip() for k, v in (body.data or {}).items() if k in COMPANY_KEYS}
    patch.update(updatedAt=_now().isoformat(), ownerType=otype)
    await CO.update_one({"_id": owner}, {"$set": patch}, upsert=True)
    return {"company": await _company(owner, otype)}


class DetailsIn(BaseModel):
    data: dict


@router.put("/{pid}/details")
async def put_details(pid: str, body: DetailsIn, authorization: Optional[str] = Header(default=None),
                      x_trade_session: Optional[str] = Header(default=None)):
    owner, otype = _owner(authorization, x_trade_session)
    p = await _project(pid, owner, otype)
    saved = p.get("docDetails") or {}
    if "items" in (body.data or {}):
        saved["items"] = _clean_items(body.data["items"])
    for k, v in (body.data or {}).items():
        if k in DETAIL_KEYS:
            saved[k] = v if isinstance(v, bool) else str(v)[:1500].strip()
    await db.trade_projects.update_one({"_id": pid}, {"$set": {"docDetails": saved, "updatedAt": _now().isoformat()}})
    return {"ok": True}


async def _context(pid, owner, otype="uid"):
    p = await _project(pid, owner, otype)
    c = await _company(owner, otype)
    d = _details(p)
    d["buyerCountry"] = duty_engine.NAME_BY_CODE.get(p.get("importer"), d["buyerCountry"])
    return p, c, d, _pricing(p, d)


@router.get("/{pid}")
async def doc_state(pid: str, region: str = "INTL", authorization: Optional[str] = Header(default=None),
                    x_trade_session: Optional[str] = Header(default=None)):
    owner, otype = _owner(authorization, x_trade_session)
    p, c, d, pr = await _context(pid, owner, otype)
    return {"company": c, "details": d, "pricing": pr, "isIndia": p.get("exporter") == INDIA,
            "hasQuote": bool(p.get("lastQuote")),
            "missing": {t: _missing(t, p, c, d, pr) for t in TYPES},
            "warnings": {t: _warnings(t, p, c, d) for t in TYPES},
            "access": await _access(owner, pid, region, otype == "uid"),
            "cover": _cover(c, d, pr, d["validityDays"])}


@router.get("/{pid}/preview")
async def preview(pid: str, type: str = "quotation", authorization: Optional[str] = Header(default=None),
                  x_trade_session: Optional[str] = Header(default=None)):
    if type not in TYPES:
        raise HTTPException(400, "Unknown document")
    owner, otype = _owner(authorization, x_trade_session)
    p, c, d, pr = await _context(pid, owner, otype)
    blocks = build_blocks(type, p, c, d, pr, await _logo(c))
    pages = render.preview_pages(blocks)
    return {"pages": ["data:image/png;base64," + base64.b64encode(b).decode() for b in pages]}


class UnlockIn(BaseModel):
    sessionId: str = ""
    region: str = "INTL"


@router.post("/{pid}/unlock")
async def unlock_quotation(pid: str, body: UnlockIn, authorization: Optional[str] = Header(default=None),
                           x_trade_session: Optional[str] = Header(default=None)):
    owner = _user(authorization, x_trade_session)
    p, c, d, pr = await _context(pid, owner)
    gid = f"{owner}:{pid}:quotation"
    if await GR.find_one({"_id": gid}):
        return {"ok": True, "via": "existing"}
    acc = await _access(owner, pid, body.region, True)
    via = "subscription" if acc["hasSubscription"] else ("free" if acc["quotation"]["freeAvailable"] else "")
    if not via:
        if not body.sessionId:
            raise HTTPException(402, "Payment required")
        tx = await _sync_status(body.sessionId)
        if tx["owner"] != owner or tx["kind"] != "download" or tx["status"] != "paid":
            raise HTTPException(402, "Payment not valid for this document")
        claim = await TX.update_one({"_id": body.sessionId, "consumed": {"$ne": True}},
                                    {"$set": {"consumed": True, "updatedAt": _now().isoformat()}})
        if claim.modified_count != 1:
            raise HTTPException(402, "Payment already used")
        via = "paid"
        await GR.update_one({"_id": gid}, {"$setOnInsert": {"owner": owner, "projectId": pid, "type": "quotation",
                                                             "via": via, "at": _now().isoformat()}}, upsert=True)
        inv = await _make_invoice(owner, tx["amount"], tx["currency"], f"Quotation - {p.get('title')}")
        did = uuid.uuid4().hex
        await DL.insert_one({"_id": did, "id": did, "owner": owner, "projectId": pid, "docType": "quotation",
                             "projectTitle": f"Quotation - {p.get('title')}", "paid": True, "free": False,
                             "amount": tx["amount"], "currency": tx["currency"], "invoiceId": inv["id"],
                             "at": _now().isoformat()})
    await GR.update_one({"_id": gid}, {"$setOnInsert": {"owner": owner, "projectId": pid, "type": "quotation",
                                                         "via": via, "at": _now().isoformat()}}, upsert=True)
    return {"ok": True, "via": via}


@router.get("/{pid}/download")
async def download(pid: str, type: str = "quotation", format: str = "pdf",
                   authorization: Optional[str] = Header(default=None),
                   x_trade_session: Optional[str] = Header(default=None)):
    if type not in TYPES or format not in ("pdf", "docx"):
        raise HTTPException(400, "Unknown document or format")
    owner = _user(authorization, x_trade_session)
    p, c, d, pr = await _context(pid, owner)
    acc = await _access(owner, pid, "INTL", True)
    if not acc[type]["unlocked"]:
        raise HTTPException(402, "A paid plan is required" if type != "quotation" else "Payment required")
    missing = _missing(type, p, c, d, pr)
    if missing:
        raise HTTPException(422, "Please complete: " + ", ".join(m["label"] for m in missing))
    blocks = build_blocks(type, p, c, d, pr, await _logo(c))
    number = {"quotation": d["quotationNo"], "proforma": d["piNo"], "commercial": d["invoiceNo"],
              "packing": d["packingListNo"]}[type]
    fname = re.sub(r"[^A-Za-z0-9_-]+", "-", f"{TYPES[type]}-{number}").strip("-")
    if format == "pdf":
        data, media = render.to_pdf(blocks), "application/pdf"
    else:
        data, media = render.to_docx(blocks), "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    await db.doc_downloads.insert_one({"owner": owner, "projectId": pid, "type": type, "format": format,
                                       "at": _now().isoformat()})
    return Response(content=data, media_type=media,
                    headers={"Content-Disposition": f'attachment; filename="{fname}.{format}"'})


# ---------------- Admin: saved document details ----------------
async def _accounts(owners):
    rows = await db.do_users_cache.find({"_id": {"$in": list(owners)}}).to_list(2000)
    return {r["_id"]: r for r in rows}


@router.get("/admin/records")
async def admin_records(q: str = "", _: dict = Depends(require_admin)):
    cos = await CO.find({}).sort("updatedAt", -1).to_list(1000)
    projs = await db.trade_projects.find({"docDetails": {"$exists": True}}).sort("updatedAt", -1).to_list(1000)
    acc = await _accounts({c["_id"] for c in cos} | {p["owner"] for p in projs})
    dls = {}
    async for r in db.doc_downloads.aggregate([{"$group": {"_id": "$projectId", "n": {"$sum": 1}}}]):
        dls[r["_id"]] = r["n"]

    def who(owner):
        a = acc.get(owner) or {}
        return {"customerId": a.get("customer_id", ""), "accountEmail": a.get("email") or "Guest"}

    companies = []
    for c in cos:
        row = {k: c.get(k, "") for k in COMPANY_KEYS if k != "logoFileId"}
        row["accountNo"] = ("••••" + str(row["accountNo"])[-4:]) if row["accountNo"] else ""
        row.update(who(c["_id"]), updatedAt=str(c.get("updatedAt", ""))[:16].replace("T", " "))
        companies.append(row)
    deals = []
    for p in projs:
        d = _details(p)
        pr = _pricing(p, d)
        row = {k: d.get(k, "") for k in ("buyerCompany", "buyerContact", "buyerPhone", "buyerEmail", "buyerAddress",
                                         "portLoading", "portDischarge", "paymentTerms")}
        row.update(who(p["owner"]), title=p.get("title", ""), product=d["description"], hs=d["hs8"],
                   route=f"{duty_engine.NAME_BY_CODE.get(p.get('exporter'), '')} → {duty_engine.NAME_BY_CODE.get(p.get('importer'), '')}",
                   incoterm=pr["term"], quantity=f"{_qty(pr['qty'])} {pr['uom']}",
                   price=f"{pr['currency']} {_money(pr['unit'], pr['dp'])}", downloads=dls.get(p["id"], 0),
                   updatedAt=str(p.get("updatedAt", ""))[:16].replace("T", " "))
        deals.append(row)
    if q.strip():
        needle = q.strip().lower()
        hit = lambda r: needle in " ".join(str(v) for v in r.values()).lower()
        companies, deals = [r for r in companies if hit(r)], [r for r in deals if hit(r)]
    return {"companies": companies, "deals": deals}
