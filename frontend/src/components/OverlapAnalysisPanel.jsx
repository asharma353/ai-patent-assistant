import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle,
  RefreshCw,
  Lightbulb,
  ExternalLink,
  TrendingUp,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Zap,
  Target,
  Lock,
  Clock,
} from 'lucide-react';
import SuggestionCard from './SuggestionCard';
import ClaimAnalysisDisplay from './ClaimAnalysisDisplay';

const OverlapAnalysisPanel = ({ sessionId, patentData, onUpdate, similarityComplete }) => {
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);
  const [expandedOverlap, setExpandedOverlap] = useState(null);
  const [generatingSuggestions, setGeneratingSuggestions] = useState(new Set());
  const [selectedOverlap, setSelectedOverlap] = useState(null);

  const hasRequiredData = patentData?.claims && patentData.claims.length > 0;
  const canAnalyze = hasRequiredData && similarityComplete;

  // Removed auto-loading of results on mount
  // User must explicitly trigger analysis by clicking "Analyze Text Overlaps"

  const loadExistingResults = async () => {
    try {
      const response = await fetch(`http://localhost:3001/api/overlap/${sessionId}/results`);
      if (response.ok) {
        const data = await response.json();
        setResults(data);
      }
    } catch (err) {
      // No existing results, that's fine
      console.log('No existing overlap results');
    }
  };

  const handleAnalyze = async () => {
    if (!hasRequiredData) {
      setError('Please complete the claims section first.');
      return;
    }

    if (!similarityComplete) {
      setError('Please run patent similarity analysis first and wait for it to complete.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`http://localhost:3001/api/overlap/${sessionId}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to analyze overlaps');
      }

      const data = await response.json();
      setResults(data);
      
      // Show notification if suggestions are being auto-generated
      if (data.autoGeneratingSuggestions > 0) {
        console.log(`🔄 Auto-generating suggestions for ${data.autoGeneratingSuggestions} overlaps in background...`);
        // Poll for updates after 5 seconds to get the auto-generated suggestions
        setTimeout(() => {
          loadExistingResults();
        }, 5000);
      }
    } catch (err) {
      console.error('Analysis error:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    setError(null);

    try {
      const response = await fetch(`http://localhost:3001/api/overlap/${sessionId}/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });

      if (!response.ok) {
        throw new Error('Failed to refresh analysis');
      }

      const data = await response.json();
      setResults(data);
      
      // Show notification if suggestions are being auto-generated
      if (data.autoGeneratingSuggestions > 0) {
        console.log(`🔄 Auto-generating suggestions for ${data.autoGeneratingSuggestions} overlaps in background...`);
        // Poll for updates after 5 seconds to get the auto-generated suggestions
        setTimeout(() => {
          loadExistingResults();
        }, 5000);
      }
    } catch (err) {
      console.error('Refresh error:', err);
      setError(err.message);
    } finally {
      setRefreshing(false);
    }
  };

  const handleGenerateSuggestions = async (overlapId) => {
    setGeneratingSuggestions(prev => new Set(prev).add(overlapId));
    setError(null);

    try {
      const response = await fetch(`http://localhost:3001/api/overlap/${sessionId}/suggestions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ overlapId, numSuggestions: 3 }),
      });

      if (!response.ok) {
        throw new Error('Failed to generate suggestions');
      }

      const data = await response.json();

      // Update the overlap with suggestions
      setResults(prev => {
        const updated = { ...prev };
        const overlapIndex = updated.overlaps.findIndex(o => o.id === overlapId);
        if (overlapIndex !== -1) {
          updated.overlaps[overlapIndex].suggestions = data.suggestions;
          updated.overlaps[overlapIndex].status = 'suggestion_generated';
        }
        return updated;
      });

      // Set this as the selected overlap to show suggestions
      setSelectedOverlap(overlapId);
    } catch (err) {
      console.error('Suggestion generation error:', err);
      setError(err.message);
    } finally {
      setGeneratingSuggestions(prev => {
        const updated = new Set(prev);
        updated.delete(overlapId);
        return updated;
      });
    }
  };

  const handleApplySuggestion = async (overlapId, suggestionId) => {
    try {
      const response = await fetch(`http://localhost:3001/api/overlap/${sessionId}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ overlapId, suggestionId }),
      });

      if (!response.ok) {
        throw new Error('Failed to apply suggestion');
      }

      const data = await response.json();

      // Update results and patent data
      setResults(data.overlapAnalysis);
      
      // Notify parent to update patent data
      if (onUpdate) {
        onUpdate(data.patentData);
      }

      // Clear selected overlap
      setSelectedOverlap(null);
    } catch (err) {
      console.error('Apply suggestion error:', err);
      setError(err.message);
    }
  };

  const getSeverityColor = (severity) => {
    switch (severity) {
      case 'high':
        return 'bg-red-50 border-red-300 text-red-800';
      case 'medium':
        return 'bg-yellow-50 border-yellow-300 text-yellow-800';
      case 'low':
        return 'bg-blue-50 border-blue-300 text-blue-800';
      default:
        return 'bg-gray-50 border-gray-300 text-gray-800';
    }
  };

  const getSeverityIcon = (severity) => {
    switch (severity) {
      case 'high':
        return <AlertTriangle className="w-5 h-5 text-red-600" />;
      case 'medium':
        return <TrendingUp className="w-5 h-5 text-yellow-600" />;
      case 'low':
        return <CheckCircle className="w-5 h-5 text-blue-600" />;
      default:
        return null;
    }
  };

  const toggleOverlapExpansion = (overlapId) => {
    setExpandedOverlap(expandedOverlap === overlapId ? null : overlapId);
  };

  const getSectionDisplayName = (sectionKey) => {
    const displayNames = {
      claims: 'Claims',
      abstract: 'Abstract',
      summary: 'Summary',
      detailedDescription: 'Detailed Description',
      background: 'Background',
      fieldOfInvention: 'Field of Invention',
    };
    return displayNames[sectionKey] || sectionKey;
  };

  return (
    <div className="bg-white rounded-lg shadow-lg p-6 h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Zap className="w-6 h-6 text-purple-600" />
          <h2 className="text-xl font-bold text-gray-800">Overlap Analysis</h2>
        </div>
        {results && (
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50"
            title="Refresh analysis"
          >
            <RefreshCw className={`w-5 h-5 text-gray-600 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      {/* Prerequisites Status Indicator */}
      <div className="mb-4 p-4 bg-gradient-to-r from-gray-50 to-blue-50 border border-gray-200 rounded-lg">
        <h3 className="text-xs font-semibold text-gray-600 mb-3 uppercase tracking-wide">Prerequisites</h3>
        <div className="space-y-2">
          {/* Claims Section Status */}
          <div className="flex items-center gap-2">
            {hasRequiredData ? (
              <CheckCircle className="w-4 h-4 text-green-600 flex-shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0" />
            )}
            <span className={`text-sm ${
              hasRequiredData ? 'text-green-700 font-medium' : 'text-gray-600'
            }`}>
              Claims Section Complete
            </span>
          </div>
          
          {/* Similar Patents Status */}
          <div className="flex items-center gap-2">
            {similarityComplete ? (
              <CheckCircle className="w-4 h-4 text-green-600 flex-shrink-0" />
            ) : (
              <Clock className="w-4 h-4 text-amber-500 flex-shrink-0" />
            )}
            <span className={`text-sm ${
              similarityComplete ? 'text-green-700 font-medium' : 'text-gray-600'
            }`}>
              Similar Patents Analysis Complete
            </span>
          </div>
          
          {/* Ready Status */}
          <div className="flex items-center gap-2 pt-2 border-t border-gray-200 mt-2">
            {canAnalyze ? (
              <CheckCircle className="w-4 h-4 text-green-600 flex-shrink-0" />
            ) : (
              <Lock className="w-4 h-4 text-gray-400 flex-shrink-0" />
            )}
            <span className={`text-sm font-semibold ${
              canAnalyze ? 'text-green-700' : 'text-gray-500'
            }`}>
              {canAnalyze ? '✓ Ready to Analyze' : 'Waiting for Prerequisites'}
            </span>
          </div>
        </div>
      </div>

      {/* Action Button - Always Visible */}
      <div className="mb-6">
        <button
          onClick={results ? handleRefresh : handleAnalyze}
          disabled={loading || refreshing || !canAnalyze}
          className="w-full bg-purple-600 text-white py-3 px-4 rounded-lg font-medium hover:bg-purple-700 transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {(loading || refreshing) ? (
            <>
              <RefreshCw className="w-5 h-5 animate-spin" />
              {results ? 'Re-running Analysis...' : 'Analyzing Overlaps...'}
            </>
          ) : (
            <>
              <Zap className="w-5 h-5" />
              {results ? 'Re-run Overlap Analysis' : 'Analyze Text Overlaps'}
            </>
          )}
        </button>
        
        {/* Helper Text */}
        {!canAnalyze && (
          <p className="text-xs text-gray-500 mt-2 text-center">
            {!hasRequiredData && 'Complete the claims section first'}
            {hasRequiredData && !similarityComplete && 'Run and complete Similar Patents analysis first'}
          </p>
        )}
        {canAnalyze && !results && (
          <p className="text-xs text-green-600 mt-2 text-center font-medium">
            All prerequisites met. Click to analyze overlaps.
          </p>
        )}
        {canAnalyze && results && (
          <p className="text-xs text-gray-500 mt-2 text-center">
            Re-run analysis with current draft and similar patents
          </p>
        )}
      </div>

      {/* Error Message */}
      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2">
          <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-red-800">Error</p>
            <p className="text-sm text-red-600">{error}</p>
          </div>
        </div>
      )}

      {/* Results */}
      {results && (
        <div className="flex-1 overflow-y-auto space-y-4">
          {/* Claim-Level Analysis */}
          {results.claimAnalysis && (
            <div className="mb-4">
              <h3 className="font-semibold text-gray-800 text-sm mb-3 flex items-center gap-2">
                <Target className="w-4 h-4 text-purple-600" />
                Claim-Level Qualitative Analysis
              </h3>
              <ClaimAnalysisDisplay claimAnalysis={results.claimAnalysis} />
            </div>
          )}

          {/* Statistics Summary */}
          {results.stats && (
            <div className="bg-gradient-to-r from-purple-50 to-blue-50 border border-purple-200 rounded-lg p-4">
              <div className="grid grid-cols-2 gap-4 text-center">
                <div>
                  <div className="text-2xl font-bold text-purple-600">
                    {results.stats.totalOverlaps}
                  </div>
                  <div className="text-xs text-gray-600">Total Overlaps</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-purple-600">
                    {results.stats.averageOverlapScore}%
                  </div>
                  <div className="text-xs text-gray-600">Avg Score</div>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-purple-200 grid grid-cols-3 gap-2 text-center text-xs">
                <div>
                  <div className="font-semibold text-red-600">{results.stats.highSeverityCount}</div>
                  <div className="text-gray-600">High</div>
                </div>
                <div>
                  <div className="font-semibold text-yellow-600">{results.stats.mediumSeverityCount}</div>
                  <div className="text-gray-600">Medium</div>
                </div>
                <div>
                  <div className="font-semibold text-blue-600">{results.stats.lowSeverityCount}</div>
                  <div className="text-gray-600">Low</div>
                </div>
              </div>
            </div>
          )}

          {/* Overlaps List */}
          {results.overlaps && results.overlaps.length > 0 ? (
            <div className="space-y-3">
              <h3 className="font-semibold text-gray-800 text-sm flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-600" />
                Detected Overlaps
              </h3>
              {results.overlaps.map((overlap, idx) => (
                <div key={overlap.id} className="border rounded-lg overflow-hidden">
                  {/* Overlap Header */}
                  <div
                    className={`border-2 p-4 cursor-pointer hover:bg-opacity-80 transition-colors ${getSeverityColor(
                      overlap.severity
                    )}`}
                    onClick={() => toggleOverlapExpansion(overlap.id)}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          {getSeverityIcon(overlap.severity)}
                          <span className="text-xs font-semibold uppercase">{overlap.severity} Severity</span>
                          <span className="text-xs">•</span>
                          <span className="text-xs">{getSectionDisplayName(overlap.draftSection)}</span>
                          {overlap.status === 'resolved' && (
                            <>
                              <span className="text-xs">•</span>
                              <span className="text-xs flex items-center gap-1">
                                <CheckCircle className="w-3 h-3" />
                                Resolved
                              </span>
                            </>
                          )}
                        </div>
                        <p className="text-sm font-medium line-clamp-2">{overlap.draftText}</p>
                      </div>
                      <div className="text-right ml-4">
                        <div className="text-xl font-bold">{overlap.overlapScore}%</div>
                        <div className="text-xs">overlap</div>
                      </div>
                    </div>

                    {/* Prior Art Source */}
                    <div className="mt-2 pt-2 border-t border-current border-opacity-20">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-medium">Prior Art:</span>
                        <span>{overlap.priorArtSource.patentNumber}</span>
                        {overlap.priorArtSource.sourceType && (
                          <>
                            <span>•</span>
                            <span className="italic opacity-90">
                              from {overlap.priorArtSource.sourceType}
                            </span>
                          </>
                        )}
                        <a
                          href={overlap.priorArtSource.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:underline flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </div>

                  {/* Expanded Details */}
                  {expandedOverlap === overlap.id && (
                    <div className="p-4 bg-white border-t">
                      {/* Comparison */}
                      <div className="space-y-3 mb-4">
                        <div>
                          <div className="text-xs font-semibold text-gray-600 mb-1">Your Draft:</div>
                          <div className="text-sm bg-red-50 p-3 rounded border border-red-200">
                            {overlap.draftText}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-gray-600 mb-1 flex items-center gap-2">
                            <span>Prior Art:</span>
                            {overlap.priorArtSource.sourceType && (
                              <span className="text-xs font-normal text-gray-500 italic">
                                (max overlap found in {overlap.priorArtSource.sourceType})
                              </span>
                            )}
                          </div>
                          <div className="text-sm bg-yellow-50 p-3 rounded border border-yellow-200">
                            {overlap.priorArtText}
                          </div>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex gap-2">
                        {overlap.status !== 'resolved' && (
                          <>
                            {!overlap.suggestions || overlap.suggestions.length === 0 ? (
                              <button
                                onClick={() => handleGenerateSuggestions(overlap.id)}
                                disabled={generatingSuggestions.has(overlap.id)}
                                className="flex-1 bg-purple-600 text-white py-2 px-4 rounded-lg text-sm font-medium hover:bg-purple-700 transition-colors disabled:bg-gray-300 flex items-center justify-center gap-2"
                              >
                                {generatingSuggestions.has(overlap.id) ? (
                                  <>
                                    <RefreshCw className="w-4 h-4 animate-spin" />
                                    Generating...
                                  </>
                                ) : (
                                  <>
                                    <Lightbulb className="w-4 h-4" />
                                    Generate Suggestions
                                  </>
                                )}
                              </button>
                            ) : (
                              <button
                                onClick={() => setSelectedOverlap(overlap.id)}
                                className="flex-1 bg-green-600 text-white py-2 px-4 rounded-lg text-sm font-medium hover:bg-green-700 transition-colors flex items-center justify-center gap-2"
                              >
                                <Sparkles className="w-4 h-4" />
                                View {overlap.suggestions.length} Suggestions
                              </button>
                            )}
                          </>
                        )}
                      </div>

                      {/* Show Suggestions */}
                      {selectedOverlap === overlap.id && overlap.suggestions && (
                        <div className="mt-4 pt-4 border-t space-y-3">
                          <div className="flex items-center justify-between">
                            <h4 className="font-semibold text-sm">Suggestions</h4>
                            <button
                              onClick={() => setSelectedOverlap(null)}
                              className="text-xs text-gray-500 hover:text-gray-700"
                            >
                              <ChevronUp className="w-4 h-4" />
                            </button>
                          </div>
                          {overlap.suggestions.map((suggestion) => (
                            <SuggestionCard
                              key={suggestion.id}
                              suggestion={suggestion}
                              onApply={() => handleApplySuggestion(overlap.id, suggestion.id)}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-gray-500">
              <CheckCircle className="w-12 h-12 mx-auto mb-2 text-green-500" />
              <p className="font-medium">No overlaps detected</p>
              <p className="text-sm">Your draft language is distinct from prior art!</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default OverlapAnalysisPanel;
