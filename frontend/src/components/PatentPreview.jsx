import { FileText, Download } from 'lucide-react';
import { patentAPI } from '../services/api';

function PatentPreview({ patentData, sessionId }) {
  const handleExportPDF = async () => {
    if (!sessionId) return;

    try {
      const blob = await patentAPI.exportPatentPDF(sessionId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'patent-application.pdf';
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Failed to export PDF:', error);
      alert('Failed to export PDF. Please try again.');
    }
  };

  const hasContent = patentData && (
    patentData.title ||
    patentData.abstract ||
    patentData.fieldOfInvention ||
    patentData.background ||
    patentData.summary ||
    patentData.detailedDescription ||
    (patentData.claims && patentData.claims.length > 0)
  );
  if (!patentData) {
    return (
      <div className="bg-white rounded-xl shadow-lg p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Patent Preview</h2>
        <div className="flex flex-col items-center justify-center py-12 text-gray-400">
          <FileText className="w-16 h-16 mb-4" />
          <p className="text-sm text-center">
            Your patent draft will appear here as you provide information
          </p>
        </div>
      </div>
    );
  }

  const renderSection = (title, content) => {
    if (!content || (Array.isArray(content) && content.length === 0)) {
      return null;
    }

    return (
      <div className="mb-6">
        <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wide mb-2 pb-2 border-b-2 border-primary-600">
          {title}
        </h3>
        {Array.isArray(content) ? (
          <ol className="space-y-2">
            {content.map((item, index) => (
              <li key={index} className="text-sm text-gray-700 leading-relaxed">
                <span className="font-medium">{index + 1}.</span> {item}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
            {content}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="bg-white rounded-xl shadow-lg p-6 max-h-[calc(100vh-24rem)] overflow-y-auto scrollbar-hide">
      <div className="flex items-center justify-between mb-4 sticky top-0 bg-white pb-2 border-b">
        <h2 className="text-lg font-semibold text-gray-900">
          Patent Preview
        </h2>
        {hasContent && (
          <button
            onClick={handleExportPDF}
            className="flex items-center space-x-1 text-primary-600 hover:text-primary-700 text-sm font-medium transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>PDF</span>
          </button>
        )}
      </div>

      <div className="space-y-6">
        {renderSection('Title', patentData.title)}
        {renderSection('Abstract', patentData.abstract)}
        {renderSection('Field of Invention', patentData.fieldOfInvention)}
        {renderSection('Background', patentData.background)}
        {renderSection('Summary', patentData.summary)}
        {renderSection('Detailed Description', patentData.detailedDescription)}
        {renderSection('Claims', patentData.claims)}
      </div>

      {!patentData.title &&
        !patentData.abstract &&
        !patentData.fieldOfInvention &&
        !patentData.background &&
        !patentData.summary &&
        !patentData.detailedDescription &&
        (!patentData.claims || patentData.claims.length === 0) && (
          <div className="flex flex-col items-center justify-center py-12 text-gray-400">
            <FileText className="w-16 h-16 mb-4" />
            <p className="text-sm text-center">
              Your patent draft will appear here as you provide information
            </p>
          </div>
        )}
    </div>
  );
}

export default PatentPreview;
