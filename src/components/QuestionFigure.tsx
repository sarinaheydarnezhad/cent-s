export function QuestionFigure({ imageFile, figureSvg }: { imageFile?: string | null; figureSvg?: string | null }) {
  const image = imageFile && /^data:image\/(png|jpeg);base64,/.test(imageFile) ? imageFile : null
  const src = image ?? (figureSvg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(figureSvg)}` : null)
  return src ? <img className="cent-question-figure" draggable={false} src={src} alt="شکل سؤال"/> : null
}
