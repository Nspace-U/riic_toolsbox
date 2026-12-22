import {
  getOperatorAvatarBranchMetrics,
  getOperatorAvatarNameMaxTextWidth,
  getOperatorAvatarProportionalNameMetrics,
  getOperatorAvatarScale,
  getScaledOperatorAvatarLength,
  normalizeOperatorAvatarOutputWidth,
  OPERATOR_AVATAR_BRANCH,
  OPERATOR_AVATAR_LAYOUT,
  type OperatorAvatarNameMetrics,
} from "@/utils/operatorAvatarLayout";
import { getOperatorAvatarOverlay } from "@/utils/operatorAvatarOverlay";

export interface OperatorAvatarGenerationOptions {
  imageUrl: string;
  operatorName: string;
  branch?: string;
  professionIconUrl?: string;
  eliteIconUrl?: string;
  rarityIconUrl?: string;
  showRarity: boolean;
  showEliteLevel: boolean;
  showProfession: boolean;
  showName: boolean;
  moodScattered: boolean;
  operatorOwned: boolean;
  operatorTrainingUpgraded: boolean;
  outputWidth?: number;
}

const imageCache = new Map<string, Promise<HTMLImageElement>>();

function loadImage(imageUrl: string): Promise<HTMLImageElement> {
  const cachedImage = imageCache.get(imageUrl);
  if (cachedImage) {
    return cachedImage;
  }

  const imagePromise = new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => {
      imageCache.delete(imageUrl);
      reject(new Error("头像图片读取失败，请检查当前阶段是否有对应资源"));
    };
    image.src = imageUrl;
  });
  imageCache.set(imageUrl, imagePromise);
  return imagePromise;
}

function loadOptionalImage(
  imageUrl: string | undefined,
): Promise<HTMLImageElement | undefined> {
  return imageUrl ? loadImage(imageUrl) : Promise.resolve(undefined);
}

interface AvatarOverlayImages {
  profession: HTMLImageElement | undefined;
  elite: HTMLImageElement | undefined;
  rarity: HTMLImageElement | undefined;
}

async function loadOverlayImages(
  options: OperatorAvatarGenerationOptions,
): Promise<AvatarOverlayImages> {
  const [profession, elite, rarity] = await Promise.all([
    loadOptionalImage(options.professionIconUrl),
    loadOptionalImage(options.eliteIconUrl),
    loadOptionalImage(options.rarityIconUrl),
  ]);
  return { profession, elite, rarity };
}

function drawMetadata(
  context: CanvasRenderingContext2D,
  images: AvatarOverlayImages,
  width: number,
  height: number,
  options: OperatorAvatarGenerationOptions,
): void {
  if (options.showProfession && images.profession) {
    const professionSize = Math.round(
      width * OPERATOR_AVATAR_LAYOUT.professionSizeRatio,
    );
    context.drawImage(images.profession, 0, 0, professionSize, professionSize);
  }

  if (options.showEliteLevel && images.elite) {
    const eliteWidth = Math.round(
      width * OPERATOR_AVATAR_LAYOUT.eliteWidthRatio,
    );
    const eliteHeight = Math.round(
      eliteWidth * (images.elite.naturalHeight / images.elite.naturalWidth),
    );
    context.drawImage(
      images.elite,
      0,
      height - eliteHeight,
      eliteWidth,
      eliteHeight,
    );
  }

  if (options.showRarity && images.rarity) {
    const rarityHeight = Math.round(
      height * OPERATOR_AVATAR_LAYOUT.rarityHeightRatio,
    );
    const rarityWidth = Math.round(
      rarityHeight * (images.rarity.naturalWidth / images.rarity.naturalHeight),
    );
    context.drawImage(
      images.rarity,
      width - rarityWidth,
      height - rarityHeight,
      rarityWidth,
      rarityHeight,
    );
  }
}

function avatarTextBaseline(
  context: CanvasRenderingContext2D,
  height: number,
): number {
  const { fontBoundingBoxAscent, fontBoundingBoxDescent } =
    context.measureText("Mg");
  return Number.isFinite(fontBoundingBoxAscent) &&
    Number.isFinite(fontBoundingBoxDescent)
    ? (height + fontBoundingBoxAscent - fontBoundingBoxDescent) / 2
    : height / 2;
}

function drawOperatorAvatarBranch(
  context: CanvasRenderingContext2D,
  width: number,
  branch: string,
  hasProfession: boolean,
) {
  const metrics = getOperatorAvatarBranchMetrics(width, branch, hasProfession);
  const { background, color, fontWeight, fontFamily } = OPERATOR_AVATAR_BRANCH;
  context.fillStyle = background;
  context.fillRect(metrics.start, 0, metrics.width, metrics.height);
  context.font = `${fontWeight} ${metrics.fontSize}px ${fontFamily}`;
  context.fillStyle = color;
  context.textAlign = "center";
  context.textBaseline = "alphabetic";
  context.fillText(
    branch,
    metrics.start + metrics.width / 2,
    avatarTextBaseline(context, metrics.height),
    metrics.width,
  );
}

export function drawOperatorAvatarName(
  context: CanvasRenderingContext2D,
  operatorName: string,
  width: number,
  nameTop: number,
  metrics: OperatorAvatarNameMetrics,
  maxTextWidth: number,
): void {
  context.font = `600 ${metrics.fontSize}px "Segoe UI", sans-serif`;
  context.fillStyle = "#000000";
  context.textAlign = "center";
  context.textBaseline = "alphabetic";
  context.fillText(
    operatorName,
    width / 2,
    nameTop + avatarTextBaseline(context, metrics.height),
    maxTextWidth,
  );
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
        return;
      }
      reject(new Error("头像图片生成失败"));
    }, "image/png");
  });
}

interface AvatarCanvas {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
}

function createAvatarCanvas(width: number, height: number): AvatarCanvas {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("当前浏览器不支持头像图片生成");
  }
  return { canvas, context };
}

export async function generateOperatorAvatar(
  options: OperatorAvatarGenerationOptions,
): Promise<Blob> {
  const image = await loadImage(options.imageUrl);
  const overlayImages = await loadOverlayImages(options);
  const sourceWidth = image.naturalWidth;
  const sourceHeight = image.naturalHeight;
  const outputWidth = normalizeOperatorAvatarOutputWidth(
    options.outputWidth,
    sourceWidth,
  );
  const scale = getOperatorAvatarScale(sourceWidth, outputWidth);

  const source = createAvatarCanvas(sourceWidth, sourceHeight);
  const context = source.context;
  context.drawImage(image, 0, 0);

  const overlay = getOperatorAvatarOverlay(
    options.operatorOwned,
    options.operatorTrainingUpgraded,
    options.moodScattered,
  );

  if (overlay === "unowned") {
    context.fillStyle = "rgba(128, 128, 128, 0.5)";
    context.fillRect(0, 0, sourceWidth, sourceHeight);
  } else if (overlay === "training") {
    context.fillStyle = "rgba(0, 255, 0, 0.5)";
    context.fillRect(0, 0, sourceWidth, sourceHeight);
  } else if (overlay === "mood") {
    context.fillStyle = "rgba(255, 0, 0, 0.5)";
    context.fillRect(0, 0, sourceWidth, sourceHeight);
  }

  drawMetadata(context, overlayImages, sourceWidth, sourceHeight, options);

  const showName = options.showName && Boolean(options.operatorName);
  const nameMetrics = showName
    ? getOperatorAvatarProportionalNameMetrics(
        options.operatorName,
        sourceWidth,
        outputWidth,
        (name, fontSize) => {
          context.font = `600 ${fontSize}px "Segoe UI", sans-serif`;
          return context.measureText(name).width;
        },
      )
    : undefined;

  const bodyHeight = getScaledOperatorAvatarLength(sourceHeight, scale);
  const output = createAvatarCanvas(
    outputWidth,
    bodyHeight + (nameMetrics ? nameMetrics.height : 0),
  );
  output.context.imageSmoothingEnabled = true;
  output.context.imageSmoothingQuality = "high";
  output.context.drawImage(source.canvas, 0, 0, outputWidth, bodyHeight);

  if (options.branch) {
    drawOperatorAvatarBranch(
      output.context,
      outputWidth,
      options.branch,
      options.showProfession && Boolean(overlayImages.profession),
    );
  }

  if (nameMetrics) {
    drawOperatorAvatarName(
      output.context,
      options.operatorName,
      outputWidth,
      bodyHeight,
      nameMetrics,
      getOperatorAvatarNameMaxTextWidth(outputWidth, nameMetrics.fontSize),
    );
  }

  return canvasToBlob(output.canvas);
}
