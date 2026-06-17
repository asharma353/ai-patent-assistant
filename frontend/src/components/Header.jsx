import { FileText, Download, Save } from 'lucide-react';

function Header({ onExport, onSaveLoad, hasPatentData }) {
  return (
    <header className="bg-white shadow-md">
      <div className="container mx-auto px-4 py-4 max-w-7xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="bg-primary-600 p-2 rounded-lg">
              <FileText className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Patent Assist</h1>
              <p className="text-sm text-gray-600">AI-Powered Patent Claim Generator</p>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <button
              onClick={onSaveLoad}
              className="flex items-center space-x-2 bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-lg transition-colors duration-200"
            >
              <Save className="w-5 h-5" />
              <span>Save / Load</span>
            </button>
            
            {hasPatentData && (
              <button
                onClick={onExport}
                className="flex items-center space-x-2 bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg transition-colors duration-200 shadow-sm"
              >
                <Download className="w-5 h-5" />
                <span>Export</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

export default Header;
