"""Renderers for trade-document blocks: PDF (fpdf2), Word (python-docx), PNG preview."""
import io
import os

from fpdf import FPDF
from fpdf.enums import MethodReturnValue
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

FONT_DIR = os.path.join(os.path.dirname(__file__), "assets", "fonts")
ACCENT = (11, 60, 93)
SOFT = (232, 240, 246)
LINES = MethodReturnValue.LINES


class _PDF(FPDF):
    def __init__(self, watermark=False):
        super().__init__(format="A4")
        self.watermark = watermark
        self.set_margins(12, 12, 12)
        self.set_auto_page_break(False)
        self.add_font("DV", "", os.path.join(FONT_DIR, "DejaVuSans.ttf"))
        self.add_font("DV", "B", os.path.join(FONT_DIR, "DejaVuSans-Bold.ttf"))
        self.set_draw_color(120, 130, 140)
        self.set_line_width(0.2)

    def header(self):
        if self.watermark:
            self.set_text_color(222, 226, 230)
            self.set_font("DV", "B", 64)
            for y in (110, 230):
                with self.rotation(32, 105, y):
                    self.text(22, y, "PREVIEW ONLY")
        self.set_text_color(0, 0, 0)
        self.set_y(12)

    def need(self, h):
        if self.get_y() + h > 287:
            self.add_page()

    def n_lines(self, w, lh, text, style, size):
        self.set_font("DV", style, size)
        return len(self.multi_cell(w, lh, text or " ", dry_run=True, output=LINES)) or 1

    def write_at(self, x, y, w, lh, text, style, size, align="L", color=(0, 0, 0)):
        self.set_font("DV", style, size)
        self.set_text_color(*color)
        self.set_xy(x, y)
        self.multi_cell(w, lh, text or "", align=align, new_x="LEFT", new_y="NEXT")
        self.set_text_color(0, 0, 0)

    # ---- blocks ----
    def letterhead(self, b):
        x, y = self.l_margin, self.get_y()
        tx = x
        if b.get("logo"):
            try:
                self.image(io.BytesIO(b["logo"]), x=x, y=y, h=17)
                tx = x + 30
            except Exception:
                pass
        lw = self.epw * 0.62 - (tx - x)
        self.write_at(tx, y, lw, 6.5, b["name"] or "Your company name", "B", 15, color=ACCENT)
        if b.get("tagline"):
            self.write_at(tx, self.get_y(), lw, 4, b["tagline"], "", 8, color=(90, 100, 110))
        for ln in b["lines"]:
            self.write_at(tx, self.get_y(), lw, 3.9, ln, "", 7.8, color=(50, 55, 60))
        left_end = self.get_y()
        rx, rw = x + self.epw * 0.62, self.epw * 0.38
        self.write_at(rx, y, rw, 9, b["title"], "B", 20, align="R", color=ACCENT)
        yy = self.get_y() + 1
        for k, v in b["meta"]:
            self.write_at(rx, yy, rw, 4.4, f"{k}: {v}", "", 8.4, align="R")
            yy = self.get_y()
        end = max(left_end, yy, y + 18) + 3
        self.set_fill_color(*ACCENT)
        self.rect(x, end, self.epw, 0.9, style="F")
        self.set_y(end + 4)

    def title_bar(self, b):
        x, y = self.l_margin, self.get_y()
        self.set_fill_color(*SOFT)
        self.rect(x, y, self.epw, 10, style="DF")
        if b.get("logo"):
            try:
                self.image(io.BytesIO(b["logo"]), x=x + 1.5, y=y + 1, h=8)
            except Exception:
                pass
        self.write_at(x, y + 2.2, self.epw, 6, b["text"], "B", 13, align="C", color=ACCENT)
        self.set_y(y + 10)

    def grid_block(self, b):
        W = self.epw
        hs = []
        for c in b["cells"]:
            w = W * c["w"]
            h = 2.6 + self.n_lines(w, 3.4, c.get("l", ""), "B", 6.6) * 3.4
            h += self.n_lines(w, 4, str(c.get("v") or ""), "", 8.3) * 4
            hs.append(h)
        H = max(hs + [11])
        self.need(H)
        x, y = self.l_margin, self.get_y()
        for c in b["cells"]:
            w = W * c["w"]
            self.rect(x, y, w, H)
            self.write_at(x, y + 1.2, w, 3.4, c.get("l", ""), "B", 6.6, color=ACCENT)
            self.write_at(x, self.get_y() + 0.4, w, 4, str(c.get("v") or ""), "", 8.3)
            x += w
        self.set_y(y + H)

    def table_block(self, b):
        W = self.epw
        if b.get("title"):
            self.need(18)
            self.set_y(self.get_y() + 3)
            self.write_at(self.l_margin, self.get_y(), W, 5, b["title"], "B", 8.6, color=ACCENT)
        cols = b["cols"]
        hh = max(self.n_lines(W * w, 3.6, t, "B", 7.2) for t, w, _a in cols) * 3.6 + 2.4
        self.need(hh + 12)
        x, y = self.l_margin, self.get_y()
        self.set_fill_color(*SOFT)
        for t, w, _a in cols:
            self.rect(x, y, W * w, hh, style="DF")
            self.write_at(x, y + 1.2, W * w, 3.6, t, "B", 7.2, align="C", color=ACCENT)
            x += W * w
        self.set_y(y + hh)
        for row in b["rows"]:
            H = max(self.n_lines(W * cols[i][1], 4.2, str(v), "", 8.3) for i, v in enumerate(row)) * 4.2 + 3
            H = max(H, 9)
            self.need(H)
            x, y = self.l_margin, self.get_y()
            for i, v in enumerate(row):
                w = W * cols[i][1]
                self.rect(x, y, w, H)
                self.write_at(x, y + 1.5, w, 4.2, str(v), "", 8.3, align=cols[i][2])
                x += w
            self.set_y(y + H)
        lw = W * 0.72
        for label, value, bold in b.get("foot", []):
            self.need(7)
            x, y = self.l_margin, self.get_y()
            if bold:
                self.set_fill_color(*SOFT)
            self.rect(x, y, lw, 6.5, style="DF" if bold else "D")
            self.rect(x + lw, y, W - lw, 6.5, style="DF" if bold else "D")
            self.write_at(x, y + 1.2, lw, 4.2, label, "B" if bold else "", 8.3, align="R")
            self.write_at(x + lw, y + 1.2, W - lw, 4.2, value, "B" if bold else "", 8.3, align="R")
            self.set_y(y + 6.5)
        if b.get("words"):
            H = self.n_lines(W, 4.2, "Amount in words: " + b["words"], "", 8) * 4.2 + 2.6
            self.need(H)
            x, y = self.l_margin, self.get_y()
            self.rect(x, y, W, H)
            self.write_at(x, y + 1.3, W, 4.2, "Amount in words: " + b["words"], "", 8)
            self.set_y(y + H)

    def text_block(self, b):
        W = self.epw
        lines = [f"{i + 1}. {ln}" if b.get("numbered") else ln for i, ln in enumerate(b["lines"])]
        H = 7 + sum(self.n_lines(W, 4.1, ln, "", 7.9) * 4.1 + 0.6 for ln in lines) + 1.5
        self.need(min(H, 60))
        x, y = self.l_margin, self.get_y()
        self.rect(x, y, W, H)
        self.write_at(x, y + 1.4, W, 4.4, b["title"].upper(), "B", 7.2, color=ACCENT)
        yy = y + 6.6
        for ln in lines:
            self.write_at(x, yy, W, 4.1, ln, "", 7.9)
            yy = self.get_y() + 0.6
        self.set_y(y + H)

    def sign_block(self, b):
        W, H = self.epw, 26
        self.need(H)
        x, y = self.l_margin, self.get_y()
        self.rect(x, y, W * 0.58, H)
        self.rect(x + W * 0.58, y, W * 0.42, H)
        yy = y + 2
        for i, ln in enumerate(b.get("left", [])):
            self.write_at(x, yy, W * 0.58, 4.2, ln, "B" if i == 0 and ln.endswith(":") else "", 7.9)
            yy = self.get_y()
        rx, rw = x + W * 0.58, W * 0.42
        self.write_at(rx, y + 2, rw, 4.4, f"For {b['company']}", "B", 8.6, align="C", color=ACCENT)
        who = " - ".join(v for v in [b.get("signatory"), b.get("designation")] if v)
        self.write_at(rx, y + H - (10 if who else 6.5), rw, 4.2, who, "", 7.9, align="C")
        self.write_at(rx, y + H - 5.6, rw, 4.2, "AUTHORISED SIGNATORY", "B", 7.2, align="C")
        self.set_y(y + H)


def to_pdf(blocks, watermark=False) -> bytes:
    pdf = _PDF(watermark)
    pdf.add_page()
    for b in blocks:
        {"letterhead": pdf.letterhead, "title": pdf.title_bar, "grid": pdf.grid_block, "table": pdf.table_block,
         "text": pdf.text_block, "sign": pdf.sign_block}[b["t"]](b)
    return bytes(pdf.output())


def preview_pages(blocks) -> list:
    import pymupdf
    doc = pymupdf.open(stream=to_pdf(blocks, watermark=True), filetype="pdf")
    return [pg.get_pixmap(dpi=96).tobytes("png") for pg in doc]


# ---------------- Word ----------------
TOTAL_CM = 18.0
HEX_ACCENT, HEX_SOFT = "0B3C5D", "E8F0F6"


def _shade(cell, fill):
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    cell._tc.get_or_add_tcPr().append(shd)


def _run(par, text, size=9, bold=False, accent=False):
    r = par.add_run(text)
    r.font.size = Pt(size)
    r.bold = bold
    if accent:
        r.font.color.rgb = RGBColor(*ACCENT)
    return r


def _para(cell, text, size=9, bold=False, accent=False, align=None, first=False):
    par = cell.paragraphs[0] if first else cell.add_paragraph()
    par.paragraph_format.space_after = Pt(0)
    par.paragraph_format.space_before = Pt(0)
    if align:
        par.alignment = align
    lines = str(text or "").split("\n")
    for i, ln in enumerate(lines):
        _run(par, ln, size, bold, accent)
        if i < len(lines) - 1:
            par.runs[-1].add_break()
    return par


def _table(doc, rows, widths, grid=True):
    t = doc.add_table(rows=rows, cols=len(widths))
    if grid:
        t.style = "Table Grid"
    t.autofit = False
    for r in t.rows:
        for i, w in enumerate(widths):
            r.cells[i].width = Cm(TOTAL_CM * w)
    return t


ALIGN = {"L": WD_ALIGN_PARAGRAPH.LEFT, "C": WD_ALIGN_PARAGRAPH.CENTER, "R": WD_ALIGN_PARAGRAPH.RIGHT}


def to_docx(blocks) -> bytes:
    doc = Document()
    sec = doc.sections[0]
    sec.page_width, sec.page_height = Cm(21), Cm(29.7)
    sec.left_margin = sec.right_margin = Cm(1.5)
    sec.top_margin = sec.bottom_margin = Cm(1.3)
    doc.styles["Normal"].font.name = "Calibri"
    doc.styles["Normal"].font.size = Pt(9)

    for b in blocks:
        t = b["t"]
        if t == "letterhead":
            tb = _table(doc, 1, [.62, .38], grid=False)
            left, right = tb.rows[0].cells
            first = True
            if b.get("logo"):
                try:
                    left.paragraphs[0].add_run().add_picture(io.BytesIO(b["logo"]), height=Cm(1.6))
                    first = False
                except Exception:
                    pass
            _para(left, b["name"] or "Your company name", 16, True, True, first=first)
            if b.get("tagline"):
                _para(left, b["tagline"], 8)
            for ln in b["lines"]:
                _para(left, ln, 8)
            _para(right, b["title"], 20, True, True, ALIGN["R"], first=True)
            for k, v in b["meta"]:
                _para(right, f"{k}: {v}", 9, align=ALIGN["R"])
            doc.add_paragraph().paragraph_format.space_after = Pt(2)
        elif t == "title":
            tb = _table(doc, 1, [1])
            _shade(tb.rows[0].cells[0], HEX_SOFT)
            _para(tb.rows[0].cells[0], b["text"], 14, True, True, ALIGN["C"], first=True)
        elif t == "grid":
            tb = _table(doc, 1, [c["w"] for c in b["cells"]])
            for cell, c in zip(tb.rows[0].cells, b["cells"]):
                _para(cell, c.get("l", ""), 7, True, True, first=True)
                _para(cell, c.get("v") or "", 9)
        elif t == "table":
            if b.get("title"):
                p = doc.add_paragraph()
                p.paragraph_format.space_before = Pt(6)
                p.paragraph_format.space_after = Pt(2)
                _run(p, b["title"], 9, True, True)
            cols = b["cols"]
            tb = _table(doc, 1 + len(b["rows"]), [w for _t, w, _a in cols])
            for cell, (title, _w, _a) in zip(tb.rows[0].cells, cols):
                _shade(cell, HEX_SOFT)
                _para(cell, title, 8, True, True, ALIGN["C"], first=True)
            for ri, row in enumerate(b["rows"]):
                for ci, v in enumerate(row):
                    _para(tb.rows[ri + 1].cells[ci], str(v), 9, align=ALIGN[cols[ci][2]], first=True)
            for label, value, bold in b.get("foot", []):
                cells = tb.add_row().cells
                if len(cells) > 1:
                    merged = cells[0].merge(cells[-2])
                else:
                    merged = cells[0]
                _para(merged, label, 9, bold, align=ALIGN["R"], first=True)
                _para(cells[-1], value, 9, bold, align=ALIGN["R"], first=True)
                if bold:
                    _shade(merged, HEX_SOFT)
                    _shade(cells[-1], HEX_SOFT)
            if b.get("words"):
                cells = tb.add_row().cells
                merged = cells[0].merge(cells[-1]) if len(cells) > 1 else cells[0]
                _para(merged, "Amount in words: " + b["words"], 8.5, first=True)
        elif t == "text":
            tb = _table(doc, 1, [1])
            cell = tb.rows[0].cells[0]
            _para(cell, b["title"].upper(), 7.5, True, True, first=True)
            for i, ln in enumerate(b["lines"]):
                _para(cell, f"{i + 1}. {ln}" if b.get("numbered") else ln, 8.5)
        elif t == "sign":
            tb = _table(doc, 1, [.58, .42])
            left, right = tb.rows[0].cells
            for i, ln in enumerate(b.get("left", [])):
                _para(left, ln, 8.5, bold=(i == 0 and ln.endswith(":")), first=(i == 0))
            _para(right, f"For {b['company']}", 9.5, True, True, ALIGN["C"], first=True)
            _para(right, "\n\n", 9)
            who = " - ".join(v for v in [b.get("signatory"), b.get("designation")] if v)
            if who:
                _para(right, who, 8.5, align=ALIGN["C"])
            _para(right, "AUTHORISED SIGNATORY", 8, True, align=ALIGN["C"])
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()
