// 慶弔見舞金支給申請書のフォーム: 申請の状況に合わせて、入力できる項目と選べる状況を切り替える。
// 規定額の書き込みと理由の確認は、フロー「慶弔見舞金申請の承認」でも行う。
var AsahiForm = window.AsahiForm || {};
window.AsahiForm = AsahiForm;

(function () {
  "use strict";
  const DRAFT = 100000000; // 下書き
  const APPLIED = 100000001; // 申請中
  const HR = 100000002; // 人事の確認待ち
  const APPROVED = 100000003; // 承認
  const RETURNED = 100000005; // 差し戻し
  const PAID = 100000006; // 支給済み
  // 今の状況から、フォームで選べる状況（ほかの状況は、フローが書き込む）
  const NEXT = { [DRAFT]: [APPLIED], [RETURNED]: [APPLIED], [APPROVED]: [PAID] };
  const APPLICANT_FIELDS = ["ya_department", "ya_applicant", "ya_employeenumber", "ya_applicationtype", "ya_targetdate", "ya_manager"];
  const HR_FIELDS = ["ya_allowance", "ya_amountreason"];
  let saved = DRAFT;

  const value = (form, name) => {
    const attribute = form.getAttribute(name);
    return attribute ? attribute.getValue() : null;
  };
  const enable = (form, names, on) => names.forEach((name) => {
    const control = form.getControl(name);
    if (control) {
      control.setDisabled(!on);
    }
  });
  const require = (form, name, on) => {
    const attribute = form.getAttribute(name);
    if (attribute) {
      attribute.setRequiredLevel(on ? "required" : "none");
    }
  };

  function setChoices(form) {
    const control = form.getControl("ya_progress");
    const next = NEXT[saved] || [];
    const labels = form.getAttribute("ya_progress").getOptions();
    control.clearOptions();
    labels.filter((o) => o.value === saved || next.includes(o.value)).forEach((o) => control.addOption(o));
    control.setDisabled(next.length === 0);
  }

  function checkAmount(form) {
    const standard = value(form, "ya_standardamount");
    const amount = value(form, "ya_allowance");
    require(form, "ya_amountreason", saved === HR && standard !== null && amount !== standard);
  }

  function checkProgress(form) {
    const progress = value(form, "ya_progress");
    require(form, "ya_manager", progress === APPLIED);
    require(form, "ya_paidon", progress === PAID);
    enable(form, ["ya_paidon"], saved === APPROVED);
  }

  async function showStandard(form) {
    const id = "ya_standard";
    form.ui.clearFormNotification(id);
    const type = value(form, "ya_applicationtype");
    if (type === null || (saved !== DRAFT && saved !== RETURNED)) {
      return;
    }
    try {
      const rules = await Xrm.WebApi.retrieveMultipleRecords("ya_allowancerule", `?$select=ya_amount&$filter=ya_applicationtype eq ${type} and statecode eq 0`);
      if (value(form, "ya_applicationtype") !== type) {
        return; // 読み込みの間に、種類が変わった
      }
      form.ui.setFormNotification(rules.entities.length ? `規定の支給額: ${rules.entities[0].ya_amount.toLocaleString("ja-JP")} 円` : "この種類の支給額は、支給規定に登録されていません。人事に連絡してください。", rules.entities.length ? "INFO" : "WARNING", id);
    } catch (error) {
      form.ui.setFormNotification("支給規定を読み込めませんでした。", "WARNING", id);
    }
  }

  function refresh(form) {
    const progress = value(form, "ya_progress");
    saved = progress === null ? DRAFT : progress;
    const editing = saved === DRAFT || saved === RETURNED;
    setChoices(form);
    enable(form, APPLICANT_FIELDS, editing);
    enable(form, HR_FIELDS, saved === HR);
    checkAmount(form);
    checkProgress(form);
    showStandard(form);
  }

  AsahiForm.onLoad = function (context) {
    const form = context.getFormContext();
    form.getAttribute("ya_applicationtype").addOnChange(() => showStandard(form));
    form.getAttribute("ya_allowance").addOnChange(() => checkAmount(form));
    form.getAttribute("ya_progress").addOnChange(() => checkProgress(form));
    form.data.entity.addOnPostSave(() => refresh(form));
    refresh(form);
  };
})();
