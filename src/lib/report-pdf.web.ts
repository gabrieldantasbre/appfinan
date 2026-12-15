export async function exportPdf(html:string) {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;width:1px;height:1px;bottom:0;border:0";
  frame.srcdoc = html;
  await new Promise<void>((resolve,reject) => {
    frame.onload = () => {
      try {
        if (!frame.contentWindow) throw new Error("Impressão indisponível.");
        frame.contentWindow.onafterprint = () => frame.remove();
        frame.contentWindow.print();
        setTimeout(() => frame.remove(),120000);
        resolve();
      } catch (e) { frame.remove(); reject(e); }
    };
    document.body.appendChild(frame);
  });
}
