import httpService from "@rbx/amp-v2-wizard/services/requestTransport";
import {
  getAmpUpsellUrlConfig,
  getAmpUpsellWithParametersUrlConfig,
} from "./constants/urlConstants";
import AmpResponse from "./AmpResponse";
import { ExtraParameter } from "../types/AmpTypes";

// function to fetch AMP response
export const fetchFeatureCheckResponse = (
  featureName: string,
  extraParameters?: ExtraParameter[],
  successfulAction?: string,
  namespace?: string,
) => {
  const encodedExtraParameters = extraParameters ? btoa(JSON.stringify(extraParameters)) : null;
  const urlConfig = getAmpUpsellWithParametersUrlConfig(
    featureName,
    encodedExtraParameters ?? undefined,
    successfulAction,
    namespace,
  );

  return new Promise(resolve => {
    httpService.get(urlConfig).then(
      ({ data }) => {
        resolve(data as AmpResponse);
      },
      e => {
        throw e;
      },
    );
  });
};

export default fetchFeatureCheckResponse;
