import PDFDocument from 'pdfkit';

export class PDFGenerator {
  /**
   * Generate a PDF document from patent data
   * @param {Object} patentData - The patent data object
   * @returns {PDFDocument} - The PDF document stream
   */
  generatePDF(patentData) {
    const doc = new PDFDocument({
      size: 'LETTER',
      margins: {
        top: 72,
        bottom: 72,
        left: 72,
        right: 72,
      },
    });

    // Title
    if (patentData.title) {
      doc
        .fontSize(16)
        .font('Helvetica-Bold')
        .text('TITLE', { align: 'center' })
        .moveDown(0.5);
      
      doc
        .fontSize(14)
        .font('Helvetica')
        .text(patentData.title, { align: 'center' })
        .moveDown(1);
      
      this.addDivider(doc);
    }

    // Abstract
    if (patentData.abstract) {
      doc
        .fontSize(14)
        .font('Helvetica-Bold')
        .text('ABSTRACT')
        .moveDown(0.5);
      
      doc
        .fontSize(11)
        .font('Helvetica')
        .text(patentData.abstract, { align: 'justify' })
        .moveDown(1);
      
      this.addDivider(doc);
    }

    // Field of Invention
    if (patentData.fieldOfInvention) {
      doc
        .fontSize(14)
        .font('Helvetica-Bold')
        .text('FIELD OF INVENTION')
        .moveDown(0.5);
      
      doc
        .fontSize(11)
        .font('Helvetica')
        .text(patentData.fieldOfInvention, { align: 'justify' })
        .moveDown(1);
      
      this.addDivider(doc);
    }

    // Background
    if (patentData.background) {
      this.ensureSpace(doc, 100);
      doc
        .fontSize(14)
        .font('Helvetica-Bold')
        .text('BACKGROUND OF THE INVENTION')
        .moveDown(0.5);
      
      doc
        .fontSize(11)
        .font('Helvetica')
        .text(patentData.background, { align: 'justify' })
        .moveDown(1);
      
      this.addDivider(doc);
    }

    // Summary
    if (patentData.summary) {
      this.ensureSpace(doc, 100);
      doc
        .fontSize(14)
        .font('Helvetica-Bold')
        .text('SUMMARY OF THE INVENTION')
        .moveDown(0.5);
      
      doc
        .fontSize(11)
        .font('Helvetica')
        .text(patentData.summary, { align: 'justify' })
        .moveDown(1);
      
      this.addDivider(doc);
    }

    // Detailed Description
    if (patentData.detailedDescription) {
      this.ensureSpace(doc, 100);
      doc
        .fontSize(14)
        .font('Helvetica-Bold')
        .text('DETAILED DESCRIPTION')
        .moveDown(0.5);
      
      doc
        .fontSize(11)
        .font('Helvetica')
        .text(patentData.detailedDescription, { align: 'justify' })
        .moveDown(1);
      
      this.addDivider(doc);
    }

    // Claims
    if (patentData.claims && patentData.claims.length > 0) {
      this.ensureSpace(doc, 100);
      doc
        .fontSize(14)
        .font('Helvetica-Bold')
        .text('CLAIMS')
        .moveDown(0.5);
      
      patentData.claims.forEach((claim, index) => {
        this.ensureSpace(doc, 50);
        doc
          .fontSize(11)
          .font('Helvetica-Bold')
          .text(`${index + 1}. `, { continued: true })
          .font('Helvetica')
          .text(claim, { align: 'justify' })
          .moveDown(0.5);
      });
    }

    // Finalize the PDF (don't add page numbers - they cause issues with streaming)
    doc.end();

    return doc;
  }

  /**
   * Add a divider line to the document
   */
  addDivider(doc) {
    const y = doc.y;
    doc
      .moveTo(72, y)
      .lineTo(540, y)
      .stroke()
      .moveDown(1);
  }

  /**
   * Ensure there's enough space on the page, add new page if needed
   */
  ensureSpace(doc, requiredSpace) {
    if (doc.y > 720 - requiredSpace) {
      doc.addPage();
    }
  }
}

export const pdfGenerator = new PDFGenerator();
