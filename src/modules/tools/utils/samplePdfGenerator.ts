import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

function toFile(bytes: Uint8Array, filename: string): File {
  const safe = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  safe.set(bytes);
  return new File([safe], filename, { type: 'application/pdf' });
}

export async function generateSampleEditablePdfFile(): Promise<File> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const p1 = doc.addPage([595, 842]);
  p1.drawText('PDFOLIR SAMPLE REPORT SUMMARY', {
    x: 52,
    y: 770,
    size: 18,
    font: bold,
    color: rgb(0.1, 0.1, 0.16),
  });
  p1.drawText('Click any dashed line in Word Mode to edit or erase text inline.', {
    x: 52,
    y: 735,
    size: 12,
    font: regular,
    color: rgb(0.18, 0.18, 0.25),
  });
  p1.drawText('Prepared Total: USD 1,250.00 · Status: Draft Review', {
    x: 52,
    y: 705,
    size: 12,
    font: regular,
    color: rgb(0.18, 0.18, 0.25),
  });

  const p2 = doc.addPage([595, 842]);
  p2.drawText('Page 2 — Editable Appendix & Terms', {
    x: 52,
    y: 760,
    size: 15,
    font: bold,
    color: rgb(0.1, 0.1, 0.16),
  });
  p2.drawText('100% private browser editing with zero server retention.', {
    x: 52,
    y: 725,
    size: 12,
    font: regular,
    color: rgb(0.18, 0.18, 0.25),
  });

  const bytes = await doc.save();
  return toFile(bytes, 'pdfolir-sample-editable.pdf');
}

export async function generateSamplePiiTestPdfFile(): Promise<File> {
  const doc = await PDFDocument.create();
  doc.setAuthor('Sample QA Author');
  doc.setTitle('Confidential Personnel Onboarding Draft');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  page.drawText('Internal Sample File (Synthetic Test PII)', { x: 50, y: 760, size: 16, font });
  page.drawText('Billing Email: finance.sample@example.org', { x: 50, y: 720, size: 12, font });
  page.drawText('Support Phone: +1-555-019-2834', { x: 50, y: 695, size: 12, font });
  page.drawText('Tax Identifier: 123-45-6789 | Portal: https://internal.example.org', {
    x: 50,
    y: 670,
    size: 12,
    font,
  });
  const bytes = await doc.save();
  return toFile(bytes, 'pdfolir-sample-pii-audit.pdf');
}

export async function generateSampleSignedPdfFile(): Promise<{
  file: File;
  expectedSha256: string;
}> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  page.drawText('PDFOLIR Electronic Signature Certificate (Sample)', {
    x: 50,
    y: 760,
    size: 15,
    font: bold,
  });
  page.drawText('Signer: Sample Organization QA · Status: Self-Verifiable Local Digest', {
    x: 50,
    y: 725,
    size: 11,
    font: regular,
  });

  const bytes = await doc.save();
  const safe = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  safe.set(bytes);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', safe);
  const expectedSha256 = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  return {
    file: new File([safe], 'pdfolir-sample-signed.pdf', { type: 'application/pdf' }),
    expectedSha256,
  };
}
