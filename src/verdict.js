const DEMO_LABELS = { PMS: 'PMS', EB: 'EB', 'EB-PMS': 'EB–PMS' };

// A demo light curve represents one illustrative candidate, not a classifier run.
// Catalogue figures are supplied summary counts and are kept separate from flux points.
export function projectVerdict(_datasets, active, catalogue = null) {
  if (active) {
    const samples = active.points.length;
    const observations = active.points.filter((point) => point.quality === 0).length;
    return {
      label: active.demo && DEMO_LABELS[active.demoType]
        ? `1 ${DEMO_LABELS[active.demoType]}`
        : 'Not classified',
      status: active.demo ? 'Illustrative candidate' : 'Classifier not run',
      samples,
      sampleNote: 'Valid flux measurements',
      observations,
      observationNote: active.hasFlags?'Unflagged measurements':'No quality selection',
      qualityFlags: active.hasFlags?samples - observations:null,
    };
  }
  if (catalogue) {
    return {
      label: `${catalogue.pmsCandidates.toLocaleString()} PMS`,
      status: `${catalogue.ebPmsCandidates.toLocaleString()} EB–PMS candidates · separate selection`,
      samples: catalogue.sampleRows,
      sampleNote: 'Catalog membership rows',
      observations: null,
      observationNote: 'No light curve loaded',
      qualityFlags: null,
    };
  }
  return {
    label: 'Awaiting data',
    status: 'No dataset selected',
    samples: 0,
    sampleNote: 'Valid flux measurements',
    observations: 0,
    observationNote: 'Unflagged measurements',
    qualityFlags: null,
  };
}
