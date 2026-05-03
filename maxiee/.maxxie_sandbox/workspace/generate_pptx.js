const pptxgen = require("pptxgenjs");
async function main() {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_16x9";
  pres.title = "Modern Presentation";
  // Slide 1: Title slide
  const slide1 = pres.addSlide();
  slide1.background = { color: "1E2761" };
  slide1.addText("Modern Presentation", { x: 0.6, y: 1.2, w: 8.8, h: 2.6, fontSize: 48, bold: true, color: "FFFFFF", align: "center", valign: "middle", });
  // Slide 2: Content slide
  const slide2 = pres.addSlide();
  slide2.background = { color: "FFFFFF" };
  slide2.addImage({ path: "https://picsum.photos/200/300", x: 0.1, y: 0.1, w: 4, h: 3, });
  slide2.addText("This is a sample presentation.", { x: 4.5, y: 0.5, w: 5, h: 1, fontSize: 24, bold: true, color: "1E2761", align: "left", valign: "top", });
  slide2.addText(
    "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
    { x: 4.5, y: 1.5, w: 5, h: 2, fontSize: 18, color: "666666", align: "left", valign: "top", }
  );
  await pres.writeFile({ fileName: "presentation.pptx" });
  console.log("Presentation generated successfully!");
}
main().catch(console.error);
