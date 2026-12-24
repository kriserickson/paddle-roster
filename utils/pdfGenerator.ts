const MINIMUM_IMAGE_DATA_LENGTH = 100;
const PAGE_MARGIN_MM = 10;
const MARGIN_COUNT = 2;

async function captureSchedule(body: HTMLElement): Promise<HTMLCanvasElement> {
  const { default: html2canvas } = await import('html2canvas');
  const { clientHeight, clientWidth } = body;
  const padding = Math.round(parseFloat(getComputedStyle(body).paddingLeft));

  // html2canvas measures text baselines with a 1px image in the host document.
  // Tailwind's block images move that marker onto the next line.
  const measurementStyle = document.createElement('style');
  measurementStyle.textContent =
    'body > div[style*="visibility: hidden"] > img[width="1"][height="1"] { display: inline; }';
  const fonts = [...body.ownerDocument.fonts].filter(font => font.status === 'loaded');
  for (const font of fonts) {
    document.fonts.add(font);
  }
  document.head.appendChild(measurementStyle);
  try {
    return await html2canvas(body, {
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
  } finally {
    measurementStyle.remove();
    for (const font of fonts) {
      document.fonts.delete(font);
    }
  }
}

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
  const iframe = document.createElement('iframe');

  try {
    // Dynamic imports for client-side only
    const { default: jsPDF } = await import('jspdf');

    // Create a temporary iframe to render the HTML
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

    await iframeDoc.fonts.ready;
    const canvas = await captureSchedule(iframeDoc.body);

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
  } finally {
    iframe.remove();
  }
}
