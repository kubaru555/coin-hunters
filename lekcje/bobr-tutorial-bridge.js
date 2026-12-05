/** Copy this module beside an external tutorial. No learner data is exchanged. */
export function createTutorialBridge({
  allowedParentOrigins,
  total,
  onAttempt = () => {},
}) {
  if (!Number.isInteger(total) || total < 1 || total > 10000)
    throw new Error("Invalid tutorial total");
  const allowed = new Set(
    allowedParentOrigins.map((value) => new URL(value).origin),
  );
  let challenge = null;
  let parentOrigin = null;
  let finished = false;
  const steps = new Set();
  const send = (type, fields = {}) => {
    if (challenge && parentOrigin)
      window.parent.postMessage(
        {
          protocol: "bobr-tutorial",
          version: 1,
          type,
          challenge,
          ...fields,
        },
        parentOrigin,
      );
  };
  const progress = () => send("progress", { completed: steps.size, total });
  const receive = (event) => {
    const data = event.data;
    if (
      window.parent === window ||
      event.source !== window.parent ||
      !allowed.has(event.origin) ||
      !data ||
      data.protocol !== "bobr-tutorial" ||
      data.version !== 1 ||
      data.type !== "init" ||
      typeof data.challenge !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        data.challenge,
      )
    )
      return;
    if (challenge !== data.challenge) {
      challenge = data.challenge;
      parentOrigin = event.origin;
      steps.clear();
      finished = false;
      onAttempt();
    }
    send("ready");
    progress();
    if (finished) send("complete");
  };
  window.addEventListener("message", receive);
  return {
    mark(step) {
      if (!Number.isInteger(step) || step < 0 || step >= total)
        throw new Error("Invalid tutorial step");
      steps.add(step);
      progress();
    },
    finish() {
      if (steps.size !== total) return false;
      finished = true;
      send("complete");
      return true;
    },
    destroy() {
      window.removeEventListener("message", receive);
    },
  };
}
