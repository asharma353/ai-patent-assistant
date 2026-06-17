import { CheckCircle2, Circle } from 'lucide-react';

const PATENT_SECTIONS = [
  { key: 'title', label: 'Title' },
  { key: 'fieldOfInvention', label: 'Field of Invention' },
  { key: 'background', label: 'Background' },
  { key: 'summary', label: 'Summary' },
  { key: 'detailedDescription', label: 'Detailed Description' },
  { key: 'claims', label: 'Claims' },
  { key: 'abstract', label: 'Abstract' },
];

function ProgressTracker({ completedSections = [] }) {
  const completedCount = completedSections.length;
  const totalSections = PATENT_SECTIONS.length;
  const progressPercentage = (completedCount / totalSections) * 100;

  return (
    <div className="bg-white rounded-xl shadow-lg p-6">
      <h2 className="text-lg font-semibold text-gray-900 mb-4">Progress</h2>

      {/* Progress Bar */}
      <div className="mb-6">
        <div className="flex justify-between text-sm text-gray-600 mb-2">
          <span>Sections Completed</span>
          <span className="font-medium">
            {completedCount}/{totalSections}
          </span>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
          <div
            className="bg-gradient-to-r from-primary-500 to-blue-600 h-full transition-all duration-500 ease-out"
            style={{ width: `${progressPercentage}%` }}
          ></div>
        </div>
      </div>

      {/* Section Checklist */}
      <div className="space-y-3">
        {PATENT_SECTIONS.map((section) => {
          const isCompleted = completedSections.includes(section.key);
          return (
            <div
              key={section.key}
              className={`flex items-center space-x-3 p-3 rounded-lg transition-colors ${
                isCompleted ? 'bg-green-50' : 'bg-gray-50'
              }`}
            >
              {isCompleted ? (
                <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
              ) : (
                <Circle className="w-5 h-5 text-gray-400 flex-shrink-0" />
              )}
              <span
                className={`text-sm font-medium ${
                  isCompleted ? 'text-green-900' : 'text-gray-700'
                }`}
              >
                {section.label}
              </span>
            </div>
          );
        })}
      </div>

      {completedCount === totalSections && (
        <div className="mt-6 p-4 bg-green-50 border border-green-200 rounded-lg">
          <p className="text-sm text-green-800 font-medium text-center">
            🎉 All sections completed! You can now export your patent.
          </p>
        </div>
      )}
    </div>
  );
}

export default ProgressTracker;
