import qrcode from "qrcode-generator";

/**
 * The squares of a QR code for `value` (error correction M: still read with a cracked or dirty screen), as an SVG path
 * on a grid of `size` × `size` cells. Drawn by the app itself, so the code never leaves the phone.
 */
export function qrPath(value: string): { size: number; d: string } {
  const qr = qrcode(0, "M");
  qr.addData(value);
  qr.make();
  const size = qr.getModuleCount();
  let d = "";
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!qr.isDark(r, c)) continue;
      // One horizontal run of dark cells per sub-path: far fewer commands than one square per cell.
      let end = c;
      while (end + 1 < size && qr.isDark(r, end + 1)) end++;
      d += `M${c} ${r}h${end - c + 1}v1h-${end - c + 1}z`;
      c = end;
    }
  }
  return { size, d };
}
