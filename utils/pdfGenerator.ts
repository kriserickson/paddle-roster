const MINIMUM_IMAGE_DATA_LENGTH = 100;
const PAGE_MARGIN_MM = 10;
const MARGIN_COUNT = 2;

export interface SimplePDFOptions {
  orientation?: 'portrait' | 'landscape';
  filename?: string;
}

/**
 * Simple PDF generation from HTML string using jsPDF and html2canvas
 */
export async function generatePDFFromHTML(htmlContent: string, options: SimplePDFOptions = {}): Promise<void> {
  // Check if we're running on the client side
  if (typeof globalThis.window === 'undefined') {
    throw new Error('PDF generation can only be performed on the client side');
  }

  const { orientation = 'landscape', filename = 'document.pdf' } = options;

  try {
    // Dynamic imports for client-side only
    const [jsPDFModule, html2canvasModule] = await Promise.all([import('jspdf'), import('html2canvas')]);

    const jsPDF = jsPDFModule.default;
    const html2canvas = html2canvasModule.default;

    // Create a temporary iframe to render the HTML
    const iframe = document.createElement('iframe');
    iframe.style.position = 'absolute';
    iframe.style.top = '-9999px';
    iframe.style.left = '0';
    iframe.style.width = orientation === 'landscape' ? '11in' : '8.5in';
    iframe.style.height = orientation === 'landscape' ? '8.5in' : '11in';
    iframe.style.border = 'none';
    iframe.style.background = 'white';

    document.body.appendChild(iframe);

    // Wait for iframe to be ready
    await new Promise(resolve => {
      iframe.onload = resolve;
      // Write the HTML content to the iframe
      const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
      if (iframeDoc) {
        iframeDoc.open();
        iframeDoc.write(htmlContent);
        iframeDoc.close();
      }
    });

    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!iframeDoc || !iframeDoc.body) {
      throw new Error('Failed to access iframe document');
    }

    // Match the frame's viewport in the canvas clone and replace the screen padding with PDF margins.
    const { clientHeight, clientWidth } = iframeDoc.body;
    const padding = Math.round(parseFloat(getComputedStyle(iframeDoc.body).paddingLeft));
    const canvas = await html2canvas(iframeDoc.body, {
      allowTaint: false,
      backgroundColor: '#ffffff',
      height: clientHeight - MARGIN_COUNT * padding,
      logging: false,
      scale: 2,
      useCORS: true,
      width: clientWidth - MARGIN_COUNT * padding,
      windowHeight: clientHeight,
      windowWidth: clientWidth,
      x: padding,
      y: padding
    });

    // Clean up iframe
    document.body.removeChild(iframe);

    // Create PDF
    const imgData = canvas.toDataURL('image/png', 1.0);

    if (!imgData || imgData === 'data:,' || imgData.length < MINIMUM_IMAGE_DATA_LENGTH) {
      throw new Error('Failed to generate image data from canvas');
    }

    const pdf = new jsPDF({
      compress: true,
      format: 'a4',
      orientation: orientation,
      unit: 'mm'
    });

    // Get page dimensions
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();

    // Fit the entire sheet inside the A4 margins, preserving its aspect ratio.
    const margin = MARGIN_COUNT * PAGE_MARGIN_MM;
    const scale = Math.min((pageWidth - margin) / canvas.width, (pageHeight - margin) / canvas.height);
    const imgWidth = canvas.width * scale;
    const imgHeight = canvas.height * scale;
    const left = (pageWidth - imgWidth) / MARGIN_COUNT;
    const top = (pageHeight - imgHeight) / MARGIN_COUNT;
    pdf.addImage(imgData, 'PNG', left, top, imgWidth, imgHeight, undefined, 'FAST');

    // Save the PDF
    pdf.save(filename);
  } catch (error) {
    console.error('Error generating PDF from HTML:', error);
    throw new Error(`Failed to generate PDF: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}
