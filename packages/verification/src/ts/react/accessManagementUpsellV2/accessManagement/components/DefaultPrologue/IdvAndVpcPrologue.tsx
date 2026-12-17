import React, { useEffect } from "react";
import type { TranslateFunction } from "@rbx/core-scripts/react";
import type { IModalService } from "../../../components/StyleGuide";
import { useSelector } from "react-redux";
import useModal from "../../../hooks/useModal";
import { Recourse, UpsellStage } from "../../../enums";
import {
  setVerificationStageRecourse,
  selectFeatureName,
  setStage,
  selectFeatureAccess,
} from "../../accessManagementSlice";
import { useAppDispatch } from "../../../store";
import { PrologueConstants } from "../../constants/viewConstants";
import {
  getPrologueTranslatedBodyText,
  getPrologueTranslatedTitle,
} from "../../constants/prologueSettings";
import {
  sendInitialUpsellPageLoadEvent,
  sendEmailParentClickEvent,
  sendVerifyCancelClickEvent,
  sendVerifyIdClickEvent,
} from "../../constants/eventConstants";

const IdvAndVpcPrologue = ({
  translate,
  onHide,
  onVpcSelected,
}: {
  translate: TranslateFunction;
  onHide: () => void;
  onVpcSelected?: () => void;
}): [React.JSX.Element, IModalService] => {
  const dispatch = useAppDispatch();
  const featureName = useSelector(selectFeatureName)!;

  const featureAccess = useSelector(selectFeatureAccess);
  const recourseResponses = featureAccess.data!.recourses;

  const defaultBodyText = PrologueConstants.Description.IdvAndVpc;

  const translatedBodyText = getPrologueTranslatedBodyText(
    featureName,
    defaultBodyText,
    translate,
    [Recourse.GovernmentId, Recourse.ParentConsentRequest],
  );

  const changeAgeBody = (
    <div>
      <div className="text-description"> {translatedBodyText} </div>
    </div>
  );

  const defaultTitle = PrologueConstants.Title.VerifyYourAge;
  const translatedTitle = getPrologueTranslatedTitle(featureName, defaultTitle, translate);

  const actionButtonTranslateKey = PrologueConstants.Action.VerifyID;
  const neutralButtonTranslateKey = PrologueConstants.Action.EmailMyParent;

  const [IdvAndVpcSelectionModal, IdvAndVpcSelectionModalService] = useModal({
    translate,
    title: translatedTitle,
    body: changeAgeBody,
    dualActionButton: true,
    actionButtonTranslateKey,
    neutralButtonTranslateKey,
    onAction: () => {
      sendVerifyIdClickEvent(featureName, false);
      const idvRecourse = recourseResponses.find(
        response => response.action === Recourse.GovernmentId,
      );
      dispatch(setVerificationStageRecourse(idvRecourse!));
      dispatch(setStage(UpsellStage.Verification));
      IdvAndVpcSelectionModalService.close();
    },
    size: "sm",
    onHide: () => {
      sendVerifyCancelClickEvent(featureName, "IdvOrVpc");
      onHide();
    },
    onNeutral: () => {
      sendEmailParentClickEvent(featureName, false);
      const vpcRecourse = recourseResponses.find(
        response => response.action !== Recourse.GovernmentId,
      );
      IdvAndVpcSelectionModalService.close();
      if (onVpcSelected) {
        onVpcSelected();
      } else {
        dispatch(setVerificationStageRecourse(vpcRecourse!));
        dispatch(setStage(UpsellStage.Verification));
      }
    },
  });

  useEffect(() => {
    IdvAndVpcSelectionModalService.open();
    sendInitialUpsellPageLoadEvent(featureName, "IdvOrVpc");
  }, []);

  return [IdvAndVpcSelectionModal, IdvAndVpcSelectionModalService];
};

export default IdvAndVpcPrologue;
