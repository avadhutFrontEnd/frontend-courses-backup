// #region mockPg
// The name must start with "mock": Jest moves jest.mock to the top of the file
const mockQuery = jest.fn();
jest.mock('pg', () => ({ Pool: jest.fn(() => ({ query: mockQuery })) }));

const { findUser } = require('./userRepo');

afterEach(() => mockQuery.mockReset());

test('returns the user and sends the id as a parameter', async () => {
  mockQuery.mockResolvedValue({ rows: [{ id: 1, name: 'Asha' }] });
  await expect(findUser(1)).resolves.toEqual({ id: 1, name: 'Asha' });
  expect(mockQuery).toHaveBeenCalledWith(expect.stringContaining('$1'), [1]);
});

test('returns null when there is no row', async () => {
  mockQuery.mockResolvedValue({ rows: [] });
  await expect(findUser(99)).resolves.toBeNull();
});
// #endregion
