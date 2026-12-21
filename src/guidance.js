export function guidance(d, period) {
  const cycles = (d.points.at(-1).time - d.points[0].time) / period;
  const notes = [
    cycles < 2
      ? "The baseline spans fewer than two trial periods. Seek more observations before interpreting repeatability."
      : "Compare alternate periods and check whether odd and even minima differ.",
  ];
  if (!d.hasFlags)
    notes.push("Quality flags are unavailable. Check the original reduction.");
  else if (d.points.some((p) => p.quality !== 0))
    notes.push(
      "Some measurements are flagged. Compare the filtered and complete profiles.",
    );
  if (d.spatial?.neighbors?.length)
    notes.push(
      "Check the Gaia field and the TESS aperture before attributing a dip to this source.",
    );
  else
    notes.push(
      "A nearby-source check is missing. Look up the field before assigning the signal.",
    );
  notes.push(
    "Youth requires independent evidence such as membership or spectroscopy. These checks leave the verdict unchanged.",
  );
  return notes.join(" ");
}
