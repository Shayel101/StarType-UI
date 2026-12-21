export function fieldSeries(spatial, mode) {
  const t = spatial.target,
    rows = spatial.neighbors.filter(
      (r) => r && Number.isFinite(r.ra) && Number.isFinite(r.dec),
    );
  return [false, true].map((selected) => {
    const data = rows.filter(
      (r) =>
        (r.id === t.id) === selected &&
        (mode !== "colour" ||
          (Number.isFinite(r.color) && Number.isFinite(r.g))),
    );
    return {
      name: selected ? "Selected source" : "Field sources",
      text: data.map((r) => String(r.id).replace(/\D/g, "")),
      type: "scatter",
      mode: "markers",
      x: data.map((r) =>
        mode === "colour"
          ? r.color
          : (((r.ra - t.ra + 540) % 360) - 180) *
            3600 *
            Math.cos((t.dec * Math.PI) / 180),
      ),
      y: data.map((r) => (mode === "colour" ? r.g : (r.dec - t.dec) * 3600)),
    };
  });
}
export function bindField(d, plot, colors) {
  const field = document.getElementById("field-view");
  if (!field) return;
  field.onchange = field.ontoggle = () => {
    if (!field.open || !field.isConnected) return;
    const mode = field.querySelector("select").value,
      c = colors(),
      colour = mode === "colour";
    const data = fieldSeries(d.spatial, mode);
    field.querySelector("output").textContent = colour
      ? (data[1].x.length ? "" : "Target photometry unavailable. ") +
        "Apparent magnitudes only. Field stars may differ in distance and extinction."
      : "Offsets from selected source. East is left. Proximity alone cannot establish blending.";
    const axis = (title, reverse) => ({
      title,
      gridcolor: c.grid,
      autorange: reverse ? "reversed" : true,
      zeroline: false,
    });
    plot(
      "field-plot",
      data.map((v, i) => ({
        ...v,
        marker: {
          size: i ? 13 : 7,
          color: i ? c.accent : c.purple,
          symbol: i ? "star" : "circle",
        },
      })),
      "",
      "",
      {
        xaxis: axis(colour ? "BP − RP (mag)" : "East offset (arcsec)", !colour),
        yaxis: {
          ...axis(colour ? "G (mag)" : "North offset (arcsec)", colour),
          ...(!colour ? { scaleanchor: "x" } : {}),
        },
      },
    );
  };
}
