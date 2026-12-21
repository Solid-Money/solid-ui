import { AccountChangedError, fetchPointsProgramFor } from '@/hooks/useRewards';
import { fetchPointsProgram } from '@/lib/api';
import { selectedRewardsUserId } from '@/store/useRewardsUpgradeStore';

jest.mock('@/lib/api', () => ({ fetchPointsProgram: jest.fn() }));
jest.mock('@/lib/utils', () => ({
  isAnyHTTPError: jest.fn(() => false),
  withRefreshToken: (run: () => unknown) => run(),
}));
jest.mock('@/store/useRewardsUpgradeStore', () => ({
  selectedRewardsUserId: jest.fn(),
  useRewardsUpgradeStore: jest.fn(),
}));
jest.mock('@/store/useUserStore', () => ({ useUserStore: jest.fn() }));
jest.mock('@/lib/refreshRewardsAfterSavings', () => ({ refreshRewardsAfterSavings: jest.fn() }));
jest.mock('@/hooks/cardDetailsQueryOptions', () => ({ cardDetailsQueryOptions: jest.fn() }));

const fetchMock = fetchPointsProgram as jest.Mock;
const selectedMock = selectedRewardsUserId as jest.Mock;

describe('fetchPointsProgramFor', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    selectedMock.mockReset();
  });

  it("returns the program while the key's account stays selected", async () => {
    selectedMock.mockReturnValue('user-a');
    fetchMock.mockResolvedValue({ live: false });
    await expect(fetchPointsProgramFor('user-a')).resolves.toEqual({ live: false });
  });

  it('sends nothing for an account that is no longer selected', async () => {
    selectedMock.mockReturnValue('user-b');
    await expect(fetchPointsProgramFor('user-a')).rejects.toBeInstanceOf(AccountChangedError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('drops a reply that lands after the selection moved', async () => {
    selectedMock.mockReturnValueOnce('user-a').mockReturnValue('user-b');
    fetchMock.mockResolvedValue({ live: true });
    await expect(fetchPointsProgramFor('user-a')).rejects.toBeInstanceOf(AccountChangedError);
  });
});
