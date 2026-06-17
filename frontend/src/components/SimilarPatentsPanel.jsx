import React, { useState } from 'react';
import { Search, RefreshCw, ExternalLink, TrendingUp, AlertTriangle, CheckCircle, ChevronDown, ChevronUp } from 'lucide-react';

const SimilarPatentsPanel = ({ sessionId, patentData, onAnalyze }) => {
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);
  const [expandedPatent, setExpandedPatent] = useState(null);

  const hasRequiredData = patentData?.claims && patentData.claims.length > 0;

  const handleAnalyze = async () => {
    if (!hasRequiredData) {
      setError('Please complete the claims section before analyzing similarity.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`http://localhost:3001/api/patent-search/${sessionId}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ searchDepth: 6 }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to analyze similarity');
      }

      const data = await response.json();
      setResults(data);
      if (onAnalyze) onAnalyze(data);
    } catch (err) {
      console.error('Analysis error:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`http://localhost:3001/api/patent-search/${sessionId}/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ searchDepth: 6 }),
      });

      if (!response.ok) {
        throw new Error('Failed to refresh analysis');
      }

      const data = await response.json();
      setResults(data);
    } catch (err) {
      console.error('Refresh error:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const getNoveltyColor = (indicator) => {
    switch (indicator) {
      case 'high': return 'text-green-600 bg-green-50';
      case 'medium': return 'text-yellow-600 bg-yellow-50';
      case 'low': return 'text-red-600 bg-red-50';
      default: return 'text-gray-600 bg-gray-50';
    }
  };

  const getScoreColor = (score) => {
    if (score >= 80) return 'bg-red-500';
    if (score >= 60) return 'bg-yellow-500';
    if (score >= 40) return 'bg-blue-500';
    return 'bg-green-500';
  };

  const togglePatentExpansion = (patentNumber) => {
    setExpandedPatent(expandedPatent === patentNumber ? null : patentNumber);
  };

  return (
    <div className="bg-white rounded-lg shadow-lg p-6 h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Search className="w-6 h-6 text-blue-600" />
          <h2 className="text-xl font-bold text-gray-800">Similar Patents</h2>
        </div>
        {results && (
          <button
            onClick={handleRefresh}
            disabled={loading}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50"
            title="Refresh analysis"
          >
            <RefreshCw className={`w-5 h-5 text-gray-600 ${loading ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      {/* Action Button */}
      {!results && (
        <div className="mb-6">
          <button
            onClick={handleAnalyze}
            disabled={loading || !hasRequiredData}
            className="w-full bg-blue-600 text-white py-3 px-4 rounded-lg font-medium hover:bg-blue-700 transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <RefreshCw className="w-5 h-5 animate-spin" />
                Analyzing...
              </>
            ) : (
              <>
                <Search className="w-5 h-5" />
                Analyze Patent Similarity
              </>
            )}
          </button>
          {!hasRequiredData && (
            <p className="text-sm text-gray-500 mt-2 text-center">
              Complete the claims section to enable similarity analysis
            </p>
          )}
        </div>
      )}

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
          {/* Analysis Summary */}
          <div className={`p-4 rounded-lg border-2 ${getNoveltyColor(results.analysis?.noveltyIndicator)}`}>
            <div className="flex items-start gap-3">
              {results.analysis?.noveltyIndicator === 'high' ? (
                <CheckCircle className="w-6 h-6 flex-shrink-0 mt-0.5" />
              ) : results.analysis?.noveltyIndicator === 'low' ? (
                <AlertTriangle className="w-6 h-6 flex-shrink-0 mt-0.5" />
              ) : (
                <TrendingUp className="w-6 h-6 flex-shrink-0 mt-0.5" />
              )}
              <div className="flex-1">
                <h3 className="font-semibold mb-1">Novelty Assessment</h3>
                <p className="text-sm mb-2">{results.analysis?.message}</p>
                <div className="text-xs space-y-1">
                  <div>Avg Similarity: {results.analysis?.averageSimilarity}%</div>
                  <div>Max Similarity: {results.analysis?.maxSimilarity}%</div>
                  <div>Patents Analyzed: {results.analysis?.totalPatentsAnalyzed}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Recommendations */}
          {results.analysis?.recommendations && results.analysis.recommendations.length > 0 && (
            <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <h3 className="font-semibold text-blue-900 mb-2 text-sm">Recommendations</h3>
              <ul className="space-y-1">
                {results.analysis.recommendations.map((rec, idx) => (
                  <li key={idx} className="text-xs text-blue-800 flex gap-2">
                    <span>•</span>
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Similar Patents List */}
          {results.similarPatents && results.similarPatents.length > 0 ? (
            <div className="space-y-3">
              <h3 className="font-semibold text-gray-800 text-sm">Top Similar Patents</h3>
              {results.similarPatents.map((patent, idx) => (
                <div
                  key={patent.patentNumber}
                  className="border border-gray-200 rounded-lg p-4 hover:border-blue-300 transition-colors"
                >
                  {/* Patent Header */}
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-semibold text-gray-500">#{idx + 1}</span>
                        <span className="text-sm font-bold text-blue-600">{patent.patentNumber}</span>
                        <a
                          href={patent.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-gray-400 hover:text-blue-600"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      </div>
                      <h4 className="text-sm font-medium text-gray-800 line-clamp-2">{patent.title}</h4>
                    </div>
                    <div className="text-right ml-4">
                      <div className="text-2xl font-bold text-gray-800">{patent.similarityScore}%</div>
                      <div className="text-xs text-gray-500">similarity</div>
                    </div>
                  </div>

                  {/* Similarity Bar */}
                  <div className="mb-3">
                    <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${getScoreColor(patent.similarityScore)} transition-all duration-500`}
                        style={{ width: `${patent.similarityScore}%` }}
                      />
                    </div>
                  </div>

                  {/* Breakdown */}
                  {patent.similarityBreakdown && (
                    <div className="grid grid-cols-3 gap-2 text-xs mb-3">
                      <div className="text-center p-2 bg-gray-50 rounded">
                        <div className="font-semibold text-gray-700">{patent.similarityBreakdown.claims}%</div>
                        <div className="text-gray-500">Claims</div>
                      </div>
                      <div className="text-center p-2 bg-gray-50 rounded">
                        <div className="font-semibold text-gray-700">{patent.similarityBreakdown.abstract}%</div>
                        <div className="text-gray-500">Abstract</div>
                      </div>
                      <div className="text-center p-2 bg-gray-50 rounded">
                        <div className="font-semibold text-gray-700">{patent.similarityBreakdown.title}%</div>
                        <div className="text-gray-500">Title</div>
                      </div>
                    </div>
                  )}

                  {/* Abstract Preview */}
                  <div>
                    <button
                      onClick={() => togglePatentExpansion(patent.patentNumber)}
                      className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700 font-medium mb-2"
                    >
                      {expandedPatent === patent.patentNumber ? (
                        <>
                          <ChevronUp className="w-4 h-4" />
                          Hide Abstract
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-4 h-4" />
                          Show Abstract
                        </>
                      )}
                    </button>
                    {expandedPatent === patent.patentNumber && (
                      <p className="text-xs text-gray-600 leading-relaxed bg-gray-50 p-3 rounded">
                        {patent.abstract || 'No abstract available.'}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-gray-500">
              <CheckCircle className="w-12 h-12 mx-auto mb-2 text-green-500" />
              <p className="font-medium">No similar patents found</p>
              <p className="text-sm">Your invention appears highly novel!</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default SimilarPatentsPanel;
