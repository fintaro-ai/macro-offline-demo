import { t } from '@app/lib/i18n';
import CircleHalfIcon from '@icon/system/regular/circle-half.svg';
import CursorIcon from '@icon/system/regular/cursor.svg';
import DesktopIcon from '@icon/system/regular/desktop.svg';
import DownloadIcon from '@icon/system/regular/download-simple.svg';
import EyeIcon from '@icon/system/regular/eye.svg';
import FileTextIcon from '@icon/system/regular/file-text.svg';
import PaletteIcon from '@icon/system/regular/palette.svg';
import PenNibIcon from '@icon/system/regular/pen-nib.svg';
import ShapesIcon from '@icon/system/regular/shapes.svg';
import SquaresFourIcon from '@icon/system/regular/squares-four.svg';
import SwatchesIcon from '@icon/system/regular/swatches.svg';
import TextAaIcon from '@icon/system/regular/text-aa.svg';
import UserCircleIcon from '@icon/system/regular/user-circle.svg';
import type { Component } from 'solid-js';

/** Every studio section; the id is also its URL segment (`/branding-studio/<id>`). */
export const SECTION_IDS = [
  'gallery',
  'brand',
  'logo',
  'colors',
  'typography',
  'shapes',
  'contrast',
  'accessibility',
  'components',
  'live',
  'devices',
  'templates',
  'export',
] as const;

export type SectionId = (typeof SECTION_IDS)[number];

export const DEFAULT_SECTION: SectionId = 'gallery';

export function isSectionId(value: unknown): value is SectionId {
  return SECTION_IDS.some((id) => id === value);
}

export type StudioSection = {
  id: SectionId;
  icon: Component<{ class?: string }>;
  readonly label: string;
  readonly description: string;
};

export type SectionGroup = {
  id: 'identity' | 'design' | 'review' | 'deliver';
  readonly label: string;
  sections: readonly StudioSection[];
};

const GALLERY: StudioSection = {
  id: 'gallery',
  icon: SwatchesIcon,
  get label() {
    return t('brandingStudio.sectionGallery');
  },
  get description() {
    return t('brandingStudio.descriptionGallery');
  },
};

const BRAND: StudioSection = {
  id: 'brand',
  icon: UserCircleIcon,
  get label() {
    return t('brandingStudio.sectionBrand');
  },
  get description() {
    return t('brandingStudio.descriptionBrand');
  },
};

const LOGO: StudioSection = {
  id: 'logo',
  icon: PenNibIcon,
  get label() {
    return t('brandingStudio.sectionLogo');
  },
  get description() {
    return t('brandingStudio.descriptionLogo');
  },
};

const COLORS: StudioSection = {
  id: 'colors',
  icon: PaletteIcon,
  get label() {
    return t('brandingStudio.sectionColors');
  },
  get description() {
    return t('brandingStudio.descriptionColors');
  },
};

const TYPOGRAPHY: StudioSection = {
  id: 'typography',
  icon: TextAaIcon,
  get label() {
    return t('brandingStudio.sectionTypography');
  },
  get description() {
    return t('brandingStudio.descriptionTypography');
  },
};

const SHAPES: StudioSection = {
  id: 'shapes',
  icon: ShapesIcon,
  get label() {
    return t('brandingStudio.sectionShapes');
  },
  get description() {
    return t('brandingStudio.descriptionShapes');
  },
};

const CONTRAST: StudioSection = {
  id: 'contrast',
  icon: CircleHalfIcon,
  get label() {
    return t('brandingStudio.sectionContrast');
  },
  get description() {
    return t('brandingStudio.descriptionContrast');
  },
};

const ACCESSIBILITY: StudioSection = {
  id: 'accessibility',
  icon: EyeIcon,
  get label() {
    return t('brandingStudio.sectionAccessibility');
  },
  get description() {
    return t('brandingStudio.descriptionAccessibility');
  },
};

const COMPONENTS: StudioSection = {
  id: 'components',
  icon: SquaresFourIcon,
  get label() {
    return t('brandingStudio.sectionComponents');
  },
  get description() {
    return t('brandingStudio.descriptionComponents');
  },
};

const LIVE: StudioSection = {
  id: 'live',
  icon: CursorIcon,
  get label() {
    return t('brandingStudio.sectionLive');
  },
  get description() {
    return t('brandingStudio.descriptionLive');
  },
};

const DEVICES: StudioSection = {
  id: 'devices',
  icon: DesktopIcon,
  get label() {
    return t('brandingStudio.sectionDevices');
  },
  get description() {
    return t('brandingStudio.descriptionDevices');
  },
};

const TEMPLATES: StudioSection = {
  id: 'templates',
  icon: FileTextIcon,
  get label() {
    return t('brandingStudio.sectionTemplates');
  },
  get description() {
    return t('brandingStudio.descriptionTemplates');
  },
};

const EXPORT: StudioSection = {
  id: 'export',
  icon: DownloadIcon,
  get label() {
    return t('brandingStudio.sectionExport');
  },
  get description() {
    return t('brandingStudio.descriptionExport');
  },
};

/** The sidebar's groups, in reading order. */
export const SECTION_GROUPS: readonly SectionGroup[] = [
  {
    id: 'identity',
    get label() {
      return t('brandingStudio.groupIdentity');
    },
    sections: [GALLERY, BRAND, LOGO],
  },
  {
    id: 'design',
    get label() {
      return t('brandingStudio.groupDesign');
    },
    sections: [COLORS, TYPOGRAPHY, SHAPES],
  },
  {
    id: 'review',
    get label() {
      return t('brandingStudio.groupReview');
    },
    sections: [CONTRAST, ACCESSIBILITY, COMPONENTS, LIVE, DEVICES],
  },
  {
    id: 'deliver',
    get label() {
      return t('brandingStudio.groupDeliver');
    },
    sections: [TEMPLATES, EXPORT],
  },
];

export const SECTIONS: readonly StudioSection[] = SECTION_GROUPS.flatMap(
  (group) => group.sections
);

export function sectionById(id: SectionId): StudioSection {
  return SECTIONS.find((section) => section.id === id) ?? GALLERY;
}
