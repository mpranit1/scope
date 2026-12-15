const PDFDocument = require('pdfkit');

/**
 * Streams a structured ScopeGuard PDF report directly to the Express response.
 */
const streamReportPdf = (res, reportTitle, projectMeta, sections) => {
  const doc = new PDFDocument({ margin: 48, size: 'A4' });

  const safeFile = reportTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="scopeguard-${safeFile}.pdf"`);
  doc.pipe(res);

  // Header bar
  doc.rect(0, 0, doc.page.width, 76).fill('#0F172A');
  doc
    .fillColor('#FFFFFF')
    .fontSize(18)
    .font('Helvetica-Bold')
    .text('ScopeGuard', 48, 22);
  doc
    .fontSize(10)
    .font('Helvetica')
    .fillColor('#CBD5E1')
    .text(reportTitle, 48, 46);
  doc
    .fontSize(9)
    .text(`Generated: ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC`, 350, 46, {
      align: 'right',
      width: doc.page.width - 398
    });

  doc.moveDown(2.5);
  doc.fillColor('#0F172A');

  // Project metadata summary box
  if (projectMeta && Object.keys(projectMeta).length > 0) {
    doc.fontSize(12).font('Helvetica-Bold').text('Project Overview');
    doc.moveDown(0.3);
    doc.fontSize(9.5).font('Helvetica');
    for (const [k, v] of Object.entries(projectMeta)) {
      doc.fillColor('#475569').text(`${k}: `, { continued: true }).fillColor('#0F172A').text(String(v ?? 'N/A'));
    }
    doc.moveDown(1);
  }

  for (const section of sections) {
    if (doc.y > doc.page.height - 140) {
      doc.addPage();
    }
    doc
      .fontSize(12)
      .font('Helvetica-Bold')
      .fillColor('#1E3A8A')
      .text(section.heading);
    doc.moveTo(48, doc.y + 2).lineTo(doc.page.width - 48, doc.y + 2).strokeColor('#CBD5E1').stroke();
    doc.moveDown(0.5);
    doc.fillColor('#0F172A').font('Helvetica').fontSize(9.5);

    if (section.summary) {
      doc.text(section.summary);
      doc.moveDown(0.5);
    }

    if (Array.isArray(section.keyValues)) {
      for (const [label, value] of section.keyValues) {
        doc.fillColor('#475569').text(`${label}: `, { continued: true }).fillColor('#0F172A').text(String(value ?? 'N/A'));
      }
      doc.moveDown(0.5);
    }

    if (Array.isArray(section.rows) && section.rows.length > 0) {
      for (const item of section.rows) {
        if (doc.y > doc.page.height - 80) {
          doc.addPage();
        }
        doc
          .font('Helvetica-Bold')
          .fillColor('#0F172A')
          .text(`• ${item.title}`);
        if (item.subtitle) {
          doc.font('Helvetica').fillColor('#475569').text(`  ${item.subtitle}`);
        }
        doc.moveDown(0.25);
      }
    } else if (Array.isArray(section.rows) && section.rows.length === 0) {
      doc.fillColor('#64748B').text('No records in this section.');
    }

    doc.moveDown(0.8);
  }

  doc.end();
};

module.exports = { streamReportPdf };
