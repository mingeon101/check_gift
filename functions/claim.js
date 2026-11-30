function reserve(state, key) {
  const total = state?.number;
  if (!Number.isSafeInteger(total) || total < 0) {
    return { state, result: { status: "unavailable" } };
  }

  const event = state.giftEvent;
  const previous = event?.winners?.[key];
  if (previous) {
    return { state, result: { status: "won", position: previous.position } };
  }

  const claimed = event?.claimed ?? 0;
  if (claimed >= total) {
    return { state, result: { status: "sold-out" } };
  }

  const position = claimed + 1;
  return {
    state: {
      ...state,
      giftEvent: {
        ...event,
        claimed: position,
        winners: { ...event?.winners, [key]: { position } },
      },
    },
    result: { status: "won", position },
  };
}

module.exports = { reserve };
