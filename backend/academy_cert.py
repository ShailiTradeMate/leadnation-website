"""Landscape PDF certificate for the Import Export course."""
import os
from fpdf import FPDF

ASSETS = os.path.join(os.path.dirname(__file__), "assets")
NAVY, CYAN, GREY = (10, 23, 51), (0, 150, 210), (90, 100, 120)


def build_certificate(name: str, number: str, issued: str, score: int, course: str) -> bytes:
    pdf = FPDF(orientation="L", unit="mm", format="A4")
    pdf.set_auto_page_break(False)
    pdf.add_page()
    pdf.add_font("DejaVu", "", os.path.join(ASSETS, "fonts", "DejaVuSans.ttf"))
    pdf.add_font("DejaVu", "B", os.path.join(ASSETS, "fonts", "DejaVuSans-Bold.ttf"))
    w, h = 297, 210
    pdf.set_draw_color(*NAVY); pdf.set_line_width(1.6); pdf.rect(8, 8, w - 16, h - 16)
    pdf.set_draw_color(*CYAN); pdf.set_line_width(0.5); pdf.rect(12, 12, w - 24, h - 24)
    pdf.image(os.path.join(ASSETS, "vametra-logo-light.png"), x=w / 2 - 17, y=16, w=34)

    def line(text, y, size, style="", color=NAVY):
        pdf.set_font("DejaVu", style, size); pdf.set_text_color(*color)
        pdf.set_xy(20, y); pdf.cell(w - 40, 10, text, align="C")

    line("CERTIFICATE OF COMPLETION", 54, 26, "B")
    line("Vametra AI Academy", 66, 12, "", CYAN)
    line("This is to certify that", 82, 12, "", GREY)
    line(name[:60], 93, 28, "B")
    pdf.set_draw_color(*CYAN); pdf.set_line_width(0.4); pdf.line(w / 2 - 70, 108, w / 2 + 70, 108)
    line("has successfully completed all parts of the course and passed the final exam of", 113, 12, "", GREY)
    line(course, 124, 18, "B")
    line(f"Exam score: {score}%", 136, 12, "", GREY)

    pdf.set_font("DejaVu", "", 10); pdf.set_text_color(*GREY)
    pdf.set_xy(28, 160); pdf.cell(80, 6, "Certificate No.")
    pdf.set_xy(28, 166); pdf.set_font("DejaVu", "B", 12); pdf.set_text_color(*NAVY); pdf.cell(80, 7, number)
    pdf.set_font("DejaVu", "", 10); pdf.set_text_color(*GREY)
    pdf.set_xy(w / 2 - 40, 160); pdf.cell(80, 6, "Date of issue", align="C")
    pdf.set_xy(w / 2 - 40, 166); pdf.set_font("DejaVu", "B", 12); pdf.set_text_color(*NAVY); pdf.cell(80, 7, issued, align="C")
    pdf.set_font("DejaVu", "", 10); pdf.set_text_color(*GREY)
    pdf.set_xy(w - 108, 160); pdf.cell(80, 6, "Issued by", align="R")
    pdf.set_xy(w - 128, 166); pdf.set_font("DejaVu", "B", 12); pdf.set_text_color(*NAVY)
    pdf.cell(100, 7, "Vametra AI Technologies Pvt Ltd", align="R")
    pdf.set_font("DejaVu", "", 8); pdf.set_text_color(*GREY)
    pdf.set_xy(20, 186); pdf.cell(w - 40, 5, "vametra.com  ·  Intelligence Beyond Borders  ·  Quote the certificate number to verify this certificate with Vametra AI.", align="C")
    return bytes(pdf.output())
