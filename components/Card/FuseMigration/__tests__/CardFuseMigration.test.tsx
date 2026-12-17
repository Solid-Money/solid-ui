import React from 'react';
import { StyleSheet } from 'react-native';

import CardFuseMigration from '@/components/Card/FuseMigration/CardFuseMigration';
import FuseMigrationCard from '@/components/Card/FuseMigration/FuseMigrationCard';
import FuseMigrationPopup from '@/components/Card/FuseMigration/FuseMigrationPopup';
import FuseMigrationSheet from '@/components/Card/FuseMigration/FuseMigrationSheet';

const { act, create } = jest.requireActual('react-test-renderer');
const mockMigration = { isEligible: false, movableUsd: 10, clearError: jest.fn() };

jest.mock('@/components/Card/FuseMigration/FuseMigrationCard', () => 'FuseMigrationCard');
jest.mock('@/components/Card/FuseMigration/FuseMigrationPopup', () => 'FuseMigrationPopup');
jest.mock('@/components/Card/FuseMigration/FuseMigrationSheet', () => 'FuseMigrationSheet');
jest.mock('@/hooks/useFuseMigration', () => ({ useFuseMigration: () => mockMigration }));
jest.mock('@/hooks/useUser', () => ({ __esModule: true, default: () => ({}) }));
jest.mock('@/store/useFuseMigrationStore', () => ({
  useFuseMigrationStore: (select: (state: { noticeSeenBy: object }) => unknown) =>
    select({ noticeSeenBy: {} }),
}));

it('keeps the dialogs out of the card stack and opens the sheet from the banner', () => {
  let root: ReturnType<typeof create>;
  act(() => {
    root = create(<CardFuseMigration active className="px-[18px]" />);
  });

  const popup = root.root.findByType(FuseMigrationPopup);
  const sheet = root.root.findByType(FuseMigrationSheet);
  expect(root.root.findAllByType(FuseMigrationCard)).toHaveLength(0);
  expect(popup.props.isOpen).toBe(false);
  expect(sheet.props.isOpen).toBe(false);
  expect(StyleSheet.flatten(popup.parent?.props.style)?.position).toBe('absolute');
  expect(sheet.parent).toBe(popup.parent);

  mockMigration.isEligible = true;
  act(() => root.update(<CardFuseMigration active className="px-[18px]" />));
  const banner = root.root.findByType(FuseMigrationCard);
  expect(banner.parent?.props.className).toBe('px-[18px]');
  act(() => banner.props.onPress());
  expect(sheet.props.isOpen).toBe(true);
  expect(sheet.props.source).toBe('banner');

  act(() => root.unmount());
});
