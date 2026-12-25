/* 사진을 브라우저에서 줄여 JPEG로 바꿉니다. 프로필 사진과 AI 인식이 함께 사용합니다. */
(() => {
  async function decode(file) {
    if (window.createImageBitmap) {
      try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch {}
    }
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return image;
    } catch {
      throw new Error("이 파일은 사진으로 열 수 없습니다. JPG, PNG, WEBP 사진을 선택해 주세요.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  async function toJpeg(file, maxSize, quality = 0.85) {
    if (!file || !file.size) throw new Error("사진 파일이 비어 있습니다.");
    if (file.size > 30 * 1024 * 1024) throw new Error("사진은 30MB 이하로 선택해 주세요.");
    const image = await decode(file);
    const width = image.naturalWidth || image.width, height = image.naturalHeight || image.height;
    const scale = Math.min(1, maxSize / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close?.();
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob) throw new Error("사진을 변환하지 못했습니다. 다른 사진을 선택해 주세요.");
    return blob;
  }
  window.GStudyImages = { toJpeg };
})();
