import { useEffect, useState } from "react";
import ExperimentationService from "@rbx/experimentation";

const getExperimentsForLayer = async (
  experimentLayer: string,
): Promise<{ [parameter: string]: unknown }> => {
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- the .NET external is a global that may be absent
  if (ExperimentationService?.getAllValuesForLayer) {
    const ixpResult = await ExperimentationService.getAllValuesForLayer(experimentLayer);
    return ixpResult;
  }

  return {};
};

const useExperiments = (experimentLayer: string): { [experimentName: string]: unknown } | null => {
  const [ixpResult, setIxpResult] = useState<{ [key: string]: unknown } | null>(null);

  useEffect(() => {
    getExperimentsForLayer(experimentLayer).then(
      data => {
        setIxpResult(data);
      },

      () => {
        // return empty object if call to experimentation service fails
        // this behaves as if user is not enrolled in any experiment
        setIxpResult({});
      },
    );
  }, [experimentLayer]);

  return ixpResult;
};

export default useExperiments;
