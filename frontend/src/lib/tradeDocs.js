import { api } from "@/lib/api";

export const DOC_PENDING_KEY = "cc_doc_pending";

// Downloads a generated trade document (pdf | docx) and saves it in the browser.
export async function downloadDoc(pid, type, format, headers = {}) {
  try {
    const res = await api.get(`/trade-docs/${pid}/download`, { params: { type, format }, headers, responseType: "blob", timeout: 60000 });
    const name = /filename="([^"]+)"/.exec(res.headers["content-disposition"] || "")?.[1] || `${type}.${format}`;
    const url = URL.createObjectURL(res.data);
    const a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return { ok: true };
  } catch (e) {
    let detail = "Download failed. Please try again.";
    try { detail = JSON.parse(await e.response.data.text()).detail || detail; } catch (_) {}
    return { ok: false, status: e.response?.status, detail };
  }
}
