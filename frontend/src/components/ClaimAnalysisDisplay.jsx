import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle,
  ChevronDown,
  ChevronUp,
  Target,
  Lightbulb,
  ExternalLink,
  Info,
} from 'lucide-react';

const ClaimAnalysisDisplay = ({ claimAnalysis }) => {
  const [expandedClaim, setExpandedClaim] = useState(null);

  if (!claimAnalysis) {
    return null;
  }

  const getRiskColor = (risk) => {
    switch (risk) {
      case 'high':
        return 'bg-red-50 border-red-300 text-red-800';
      case 'medium':
        return 'bg-yellow-50 border-yellow-300 text-yellow-800';
      case 'low':
        return 'bg-green-50 border-green-300 text-green-800';
      default:
        return 'bg-gray-50 border-gray-300 text-gray-800';
    }
  };

  const getRiskIcon = (risk) => {
    switch (risk) {
      case 'high':
        return <AlertTriangle className="w-5 h-5 text-red-600" />;
      case 'medium':
        return <Info className="w-5 h-5 text-yellow-600" />;
      case 'low':
        return <CheckCircle className="w-5 h-5 text-green-600" />;
      default:
        return null;
    }
  };

  const toggleClaim = (claimNumber) => {
    setExpandedClaim(expandedClaim === claimNumber ? null : claimNumber);
  };

  const renderClaimCard = (claimAnalysis) => {
    const isExpanded = expandedClaim === claimAnalysis.claimNumber;

    return (
      <div
        key={claimAnalysis.claimNumber}
        className={`border-2 rounded-lg overflow-hidden ${getRiskColor(claimAnalysis.overallRisk)}`}
      >
        {/* Header */}
        <div
          className="p-4 cursor-pointer hover:opacity-80 transition-opacity"
          onClick={() => toggleClaim(claimAnalysis.claimNumber)}
        >
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-2">
                {getRiskIcon(claimAnalysis.overallRisk)}
                <span className="font-bold">Claim {claimAnalysis.claimNumber}</span>
                <span className="text-xs px-2 py-1 bg-white bg-opacity-50 rounded">
                  {claimAnalysis.isIndependent ? 'Independent' : 'Dependent'}
                </span>
                <span className="text-xs uppercase font-semibold">
                  {claimAnalysis.overallRisk} Risk
                </span>
              </div>
              <p className="text-sm line-clamp-2">{claimAnalysis.claimText}</p>
            </div>
            <div className="ml-4">
              {isExpanded ? (
                <ChevronUp className="w-5 h-5" />
              ) : (
                <ChevronDown className="w-5 h-5" />
              )}
            </div>
          </div>

          {/* Quick Stats */}
          {claimAnalysis.similarities && claimAnalysis.similarities.length > 0 && (
            <div className="mt-2 pt-2 border-t border-current border-opacity-20">
              <div className="text-xs flex items-center gap-4">
                <span>
                  {claimAnalysis.similarities.length} similar patent(s) found
                </span>
                <span>
                  Max similarity: {claimAnalysis.similarities[0].score}%
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Expanded Details */}
        {isExpanded && (
          <div className="px-4 pb-4 space-y-4 bg-white">
            {/* Technical Features */}
            {claimAnalysis.technicalFeatures && claimAnalysis.technicalFeatures.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold mb-2 flex items-center gap-1">
                  <Target className="w-4 h-4" />
                  Technical Features
                </h4>
                <div className="flex flex-wrap gap-2">
                  {claimAnalysis.technicalFeatures.map((feature, idx) => (
                    <span
                      key={idx}
                      className="text-xs px-2 py-1 bg-blue-100 text-blue-800 rounded"
                    >
                      {feature}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Similar Patents */}
            {claimAnalysis.similarities && claimAnalysis.similarities.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold mb-2">Prior Art Similarities</h4>
                <div className="space-y-2">
                  {claimAnalysis.similarities.map((sim, idx) => (
                    <div
                      key={idx}
                      className="border border-gray-200 rounded p-3 bg-gray-50"
                    >
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm">
                              {sim.priorArt.patentNumber}
                            </span>
                            <a
                              href={sim.priorArt.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-blue-600 hover:text-blue-700"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                          <p className="text-xs text-gray-600 line-clamp-1">
                            {sim.priorArt.title}
                          </p>
                        </div>
                        <div className="text-right">
                          <div className="text-lg font-bold">{sim.score}%</div>
                          <div className="text-xs text-gray-500">similar</div>
                        </div>
                      </div>

                      {/* Matched Elements */}
                      {sim.matchedElements && sim.matchedElements.length > 0 && (
                        <div className="mt-2">
                          <div className="text-xs font-semibold text-red-700 mb-1">
                            Matched Elements:
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {sim.matchedElements.map((elem, i) => (
                              <span
                                key={i}
                                className="text-xs px-2 py-0.5 bg-red-100 text-red-700 rounded"
                              >
                                {elem}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Novelty Gaps */}
                      {sim.noveltyGaps && sim.noveltyGaps.length > 0 && (
                        <div className="mt-2">
                          <div className="text-xs font-semibold text-green-700 mb-1">
                            Your Unique Features:
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {sim.noveltyGaps.slice(0, 3).map((gap, i) => (
                              <span
                                key={i}
                                className="text-xs px-2 py-0.5 bg-green-100 text-green-700 rounded"
                              >
                                {gap}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Recommendation */}
                      <div className="mt-2 pt-2 border-t border-gray-300">
                        <p className="text-xs text-gray-700">{sim.recommendation}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Suggested Modifications */}
            {claimAnalysis.suggestedModifications &&
              claimAnalysis.suggestedModifications.length > 0 && (
                <div>
                  <h4 className="text-sm font-semibold mb-2 flex items-center gap-1">
                    <Lightbulb className="w-4 h-4 text-yellow-600" />
                    Suggested Modifications
                  </h4>
                  <div className="space-y-2">
                    {claimAnalysis.suggestedModifications.map((mod, idx) => (
                      <div
                        key={idx}
                        className={`border rounded p-3 ${
                          mod.priority === 'high'
                            ? 'border-red-300 bg-red-50'
                            : mod.priority === 'medium'
                            ? 'border-yellow-300 bg-yellow-50'
                            : 'border-blue-300 bg-blue-50'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <span
                            className={`text-xs font-semibold px-2 py-1 rounded ${
                              mod.priority === 'high'
                                ? 'bg-red-200 text-red-800'
                                : mod.priority === 'medium'
                                ? 'bg-yellow-200 text-yellow-800'
                                : 'bg-blue-200 text-blue-800'
                            }`}
                          >
                            {mod.priority.toUpperCase()}
                          </span>
                          <div className="flex-1">
                            <p className="text-sm font-medium mb-1">
                              {mod.type.replace(/_/g, ' ').toUpperCase()}
                            </p>
                            <p className="text-xs text-gray-700">{mod.suggestion}</p>
                            {mod.example && (
                              <p className="text-xs text-gray-600 mt-1 italic">
                                {mod.example}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Overall Assessment */}
      {claimAnalysis.overallAssessment && (
        <div
          className={`p-4 rounded-lg border-2 ${getRiskColor(
            claimAnalysis.overallAssessment.overallRisk
          )}`}
        >
          <div className="flex items-start gap-3">
            {getRiskIcon(claimAnalysis.overallAssessment.overallRisk)}
            <div className="flex-1">
              <h3 className="font-semibold mb-1">Overall Claim Assessment</h3>
              <p className="text-sm mb-2">{claimAnalysis.overallAssessment.message}</p>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="text-center p-2 bg-white bg-opacity-50 rounded">
                  <div className="font-bold text-red-700">
                    {claimAnalysis.overallAssessment.riskBreakdown.high}
                  </div>
                  <div>High Risk</div>
                </div>
                <div className="text-center p-2 bg-white bg-opacity-50 rounded">
                  <div className="font-bold text-yellow-700">
                    {claimAnalysis.overallAssessment.riskBreakdown.medium}
                  </div>
                  <div>Medium Risk</div>
                </div>
                <div className="text-center p-2 bg-white bg-opacity-50 rounded">
                  <div className="font-bold text-green-700">
                    {claimAnalysis.overallAssessment.riskBreakdown.low}
                  </div>
                  <div>Low Risk</div>
                </div>
              </div>
              {claimAnalysis.overallAssessment.priorityClaims &&
                claimAnalysis.overallAssessment.priorityClaims.length > 0 && (
                  <div className="mt-2 text-xs">
                    <span className="font-semibold">Priority Claims to Review: </span>
                    {claimAnalysis.overallAssessment.priorityClaims.join(', ')}
                  </div>
                )}
            </div>
          </div>
        </div>
      )}

      {/* Independent Claims */}
      {claimAnalysis.independentClaimAnalysis &&
        claimAnalysis.independentClaimAnalysis.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold mb-2 text-gray-700">
              Independent Claims ({claimAnalysis.independentClaimAnalysis.length})
            </h3>
            <div className="space-y-2">
              {claimAnalysis.independentClaimAnalysis.map(renderClaimCard)}
            </div>
          </div>
        )}

      {/* Dependent Claims */}
      {claimAnalysis.dependentClaimAnalysis &&
        claimAnalysis.dependentClaimAnalysis.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold mb-2 text-gray-700">
              Dependent Claims ({claimAnalysis.dependentClaimAnalysis.length})
            </h3>
            <div className="space-y-2">
              {claimAnalysis.dependentClaimAnalysis.map(renderClaimCard)}
            </div>
          </div>
        )}
    </div>
  );
};

export default ClaimAnalysisDisplay;
