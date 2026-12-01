import type { IconName } from '../components/ui';
import type { DocCategory } from '../store/types';

export const CATEGORY_ICON: Record<DocCategory, IconName> = {
  passport: 'globe-outline',
  identity: 'id-card-outline',
  driving_license: 'car-outline',
  health: 'medkit-outline',
  property: 'home-outline',
  invoice: 'document-text-outline',
  receipt: 'receipt-outline',
  warranty: 'shield-checkmark-outline',
  contract: 'create-outline',
  insurance: 'umbrella-outline',
  travel: 'airplane-outline',
  personal: 'person-circle-outline',
  other: 'folder-outline',
};

export const CURRENCIES = ['USD', 'EUR', 'TRY', 'GBP', 'AED', 'SAR', 'CHF', 'JPY', 'CAD', 'AUD'];
