import React, { useState } from 'react';
import { Check, X, ArrowRight, TrendingDown, Target, Sparkles } from 'lucide-react';

const SuggestionCard = ({ suggestion, onApply, onReject }) => {
  const [showDiff, setShowDiff] = useState(false);
  const [applying, setApplying] = useState(false);

  const handleApply = async () => {
    setApplying(true);
    try {
      await onApply();
    } finally {
      setApplying(false);
    }
  };

  const getAccuracyColor = (score) => {
    if (score >= 90) return 'text-green-600 bg-green-50';
    if (score >= 80) return 'text-blue-600 bg-blue-50';
    if (score >= 70) return 'text-yellow-600 bg-yellow-50';
    return 'text-red-600 bg-red-50';
  };

  const getReductionColor = (score) => {
    if (score >= 70) return 'text-green-600 bg-green-50';
    if (score >= 50) return 'text-blue-600 bg-blue-50';
    return 'text-gray-600 bg-gray-50';
  };

  // Simple diff highlighting
  const renderTextDiff = () => {
    const originalWords = suggestion.originalText.toLowerCase().split(/\s+/);
    const revisedWords = suggestion.revisedText.toLowerCase().split(/\s+/);
    
    const originalSet = new Set(originalWords);
    const revisedSet = new Set(revisedWords);

    return (
      <div className="space-y-3">
        <div>
          <div className="text-xs font-semibold text-gray-600 mb-1 flex items-center gap-1">
            <X className="w-3 h-3 text-red-600" />
            Original:
          </div>
          <div className="text-sm bg-red-50 p-3 rounded border border-red-200">
            {suggestion.originalText.split(/(\s+)/).map((part, idx) => {
              const word = part.trim().toLowerCase();
              const isRemoved = word && !revisedSet.has(word);
              return (
                <span
                  key={idx}
                  className={isRemoved ? 'bg-red-200 px-1 rounded' : ''}
                >
                  {part}
                </span>
              );
            })}
          </div>
        </div>
        <div>
          <div className="text-xs font-semibold text-gray-600 mb-1 flex items-center gap-1">
            <Check className="w-3 h-3 text-green-600" />
            Revised:
          </div>
          <div className="text-sm bg-green-50 p-3 rounded border border-green-200">
            {suggestion.revisedText.split(/(\s+)/).map((part, idx) => {
              const word = part.trim().toLowerCase();
              const isAdded = word && !originalSet.has(word);
              return (
                <span
                  key={idx}
                  className={isAdded ? 'bg-green-200 px-1 rounded' : ''}
                >
                  {part}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden hover:border-purple-300 transition-colors">
      {/* Header */}
      <div className="bg-gradient-to-r from-purple-50 to-blue-50 p-3 border-b">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-purple-600" />
            <span className="text-sm font-semibold text-gray-800">
              Suggestion #{suggestion.id}
            </span>
          </div>
          <div className="flex gap-2">
            {/* Technical Accuracy Badge */}
            <div className={`px-2 py-1 rounded-full text-xs font-medium ${getAccuracyColor(suggestion.technicalAccuracy)}`}>
              <div className="flex items-center gap-1">
                <Target className="w-3 h-3" />
                {suggestion.technicalAccuracy}% Accurate
              </div>
            </div>
            {/* Overlap Reduction Badge */}
            <div className={`px-2 py-1 rounded-full text-xs font-medium ${getReductionColor(suggestion.overlapReduction)}`}>
              <div className="flex items-center gap-1">
                <TrendingDown className="w-3 h-3" />
                {suggestion.overlapReduction}% Reduced
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-4 space-y-3">
        {/* Prior Art Reference - Highlighted */}
        {suggestion.priorArtReference && (
          <div className="bg-yellow-50 border-l-4 border-yellow-400 p-3 rounded-r">
            <div className="text-xs font-semibold text-yellow-800 mb-1 flex items-center gap-1">
              <Target className="w-3 h-3" />
              Addresses This Prior Art Language:
            </div>
            <div className="text-sm text-yellow-900 italic font-medium">
              "{suggestion.priorArtReference}"
            </div>
          </div>
        )}

        {/* Toggle Diff View */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => setShowDiff(!showDiff)}
            className="text-sm text-purple-600 hover:text-purple-700 font-medium flex items-center gap-1"
          >
            {showDiff ? 'Hide' : 'Show'} Detailed Changes
            <ArrowRight className={`w-4 h-4 transition-transform ${showDiff ? 'rotate-90' : ''}`} />
          </button>
        </div>

        {/* Show either simple view or diff view */}
        {showDiff ? (
          renderTextDiff()
        ) : (
          <div>
            <div className="text-xs font-semibold text-gray-600 mb-1">Revised Text:</div>
            <div className="text-sm bg-gray-50 p-3 rounded border border-gray-200">
              {suggestion.revisedText}
            </div>
          </div>
        )}

        {/* Reasoning */}
        <div>
          <div className="text-xs font-semibold text-gray-600 mb-1">Why this helps:</div>
          <div className="text-xs text-gray-700 bg-blue-50 p-3 rounded border border-blue-200">
            {suggestion.reasoning}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-2 pt-2">
          <button
            onClick={handleApply}
            disabled={applying}
            className="flex-1 bg-green-600 text-white py-2 px-4 rounded-lg text-sm font-medium hover:bg-green-700 transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {applying ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Applying...
              </>
            ) : (
              <>
                <Check className="w-4 h-4" />
                Apply This Suggestion
              </>
            )}
          </button>
          {onReject && (
            <button
              onClick={onReject}
              disabled={applying}
              className="px-4 py-2 rounded-lg text-sm font-medium border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50 flex items-center gap-2"
            >
              <X className="w-4 h-4" />
              Reject
            </button>
          )}
        </div>
      </div>

      {/* Quality Indicators */}
      <div className="bg-gray-50 px-4 py-2 border-t grid grid-cols-2 gap-4 text-xs">
        <div>
          <div className="text-gray-500">Technical Accuracy</div>
          <div className="flex items-center gap-2 mt-1">
            <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  suggestion.technicalAccuracy >= 90 ? 'bg-green-500' :
                  suggestion.technicalAccuracy >= 80 ? 'bg-blue-500' :
                  suggestion.technicalAccuracy >= 70 ? 'bg-yellow-500' : 'bg-red-500'
                }`}
                style={{ width: `${suggestion.technicalAccuracy}%` }}
              />
            </div>
            <span className="font-semibold text-gray-700">{suggestion.technicalAccuracy}%</span>
          </div>
        </div>
        <div>
          <div className="text-gray-500">Overlap Reduction</div>
          <div className="flex items-center gap-2 mt-1">
            <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  suggestion.overlapReduction >= 70 ? 'bg-green-500' :
                  suggestion.overlapReduction >= 50 ? 'bg-blue-500' : 'bg-gray-500'
                }`}
                style={{ width: `${suggestion.overlapReduction}%` }}
              />
            </div>
            <span className="font-semibold text-gray-700">{suggestion.overlapReduction}%</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SuggestionCard;
