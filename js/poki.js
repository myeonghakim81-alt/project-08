window.Poki = (function () {
  const sdk = window.PokiSDK;
  let ready = false;
  if (sdk) {
    sdk.init().then(() => { ready = true; }).catch(() => { ready = false; });
  }
  function safe(fn) {
    try { fn(); } catch (e) { /* SDK 쪽 오류로 게임이 멈추지 않도록 무시 */ }
  }
  return {
    loadingFinished() { if (sdk) safe(() => sdk.gameLoadingFinished()); },
    gameplayStart() { if (sdk && ready) safe(() => sdk.gameplayStart()); },
    gameplayStop() { if (sdk && ready) safe(() => sdk.gameplayStop()); },
    commercialBreak(cb) {
      if (sdk && ready) { sdk.commercialBreak().then(cb).catch(cb); }
      else { cb(); }
    },
    rewardedBreak(onResult) {
      if (sdk && ready) {
        sdk.rewardedBreak().then((success) => onResult(!!success)).catch(() => onResult(false));
      } else {
        onResult(true);
      }
    },
  };
})();
