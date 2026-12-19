/* Made-up captions for demonstrations. They do not come from a real lecture. */
const SAMPLE_FILES = (() => {
  const times = [
    "00:00:01,000 --> 00:00:06,000",
    "00:00:06,000 --> 00:00:11,000",
    "00:00:11,000 --> 00:00:16,000",
    "00:00:16,000 --> 00:00:21,000",
  ];
  const srt = (lines) => lines.map((line, i) => `${i + 1}\n${times[i]}\n${line}\n`).join("\n");
  return [
    {
      name: "Sample_Master.srt",
      text: srt([
        "Today we will look at how plants make food from light.",
        "This does not happen at night, because there is no sunlight.",
        "Chlorophyll is the green pigment inside the leaf.",
        "Please read chapter 12 before the next seminar.",
      ]),
    },
    {
      name: "Sample_Service A.srt",
      text: srt([
        "Today we'll look at how plants make food from light.",
        "This does not happen at night because there is no sunlight.",
        "Chlorophyll is a green pigment inside the leaf.",
        "Please read chapter 12 before the next seminar.",
      ]),
    },
    {
      name: "Sample_Service B.srt",
      text: srt([
        "So, um, today we will look at how plants make food from light.",
        "This does happen at night, because there is, there is no sun light.",
        "Chloroform is the green pigment inside the leaf.",
        "Um, please read chapter 20 before the next seminar.",
      ]),
    },
  ];
})();
