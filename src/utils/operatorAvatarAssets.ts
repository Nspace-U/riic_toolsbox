const AVATAR_METADATA_ICON_BASE_PATH = "assets/raw";

const PROFESSION_LABELS: Record<string, string> = {
  CASTER: "术师",
  MEDIC: "医疗",
  PIONEER: "先锋",
  SNIPER: "狙击",
  SPECIAL: "特种",
  SUPPORT: "辅助",
  TANK: "重装",
  WARRIOR: "近卫",
};

function localAvatarMetadataIconUrl(
  directory: string,
  fileName: string,
): string {
  return `${import.meta.env.BASE_URL}${AVATAR_METADATA_ICON_BASE_PATH}/${directory}/${fileName}`;
}

export function getEliteIconUrl(eliteLevel: number): string {
  return localAvatarMetadataIconUrl(
    "elite_icon",
    `elite_${eliteLevel}_large.png`,
  );
}

export function getRarityIconUrl(rarity: number): string {
  const rarityIndex = Math.max(0, rarity - 1);
  return localAvatarMetadataIconUrl(
    "rarity_icon",
    `rarity_yellow_${rarityIndex}.png`,
  );
}

export function getProfessionIconUrl(profession: string): string | undefined {
  const professionLabel = PROFESSION_LABELS[profession] ?? profession;
  return Object.values(PROFESSION_LABELS).includes(professionLabel)
    ? localAvatarMetadataIconUrl(
        "profession_icon",
        encodeURIComponent(`图标_职业_${professionLabel}.png`),
      )
    : undefined;
}
