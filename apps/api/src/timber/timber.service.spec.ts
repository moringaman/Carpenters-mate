import { TimberService } from './timber.service';
import { Timber } from './timber.entity';

const row = (o: Partial<Timber>): Timber =>
  ({
    id: 1,
    category: 'redwood',
    type: '75mm x 50mm PAR Redwood 2.4m',
    size: '75x50',
    price: 10,
    priceUnit: null,
    productUrl: 'https://example.test/redwood',
    quickCode: '3841-24',
    description: null,
    isAvailable: true,
    kind: 'solid',
    thicknessMm: 44,
    widthMm: 69,
    lengthMm: 2400,
    source: 'savoy',
    ...o,
  }) as unknown as Timber;

describe('TimberService species estimates', () => {
  const find = jest.fn();
  const service = new TimberService({ find } as never, {} as never);

  beforeEach(() => find.mockReset());

  it('serves oak as redwood rows at the oak multiplier, labelled as estimates', async () => {
    find.mockResolvedValue([row({})]);
    const [oak] = await service.findByCategory('oak');
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { category: 'redwood', isAvailable: true },
      }),
    );
    expect(oak).toMatchObject({
      category: 'oak',
      type: '75mm x 50mm PAR Oak 2.4m',
      price: 35,
      source: 'estimate',
      estimateBasis: '3.5 × redwood',
      quickCode: 'oak-3841-24',
      productUrl: null,
      lengthMm: 2400,
    });
  });

  it('leaves real categories alone', async () => {
    find.mockResolvedValue([row({})]);
    const [red] = await service.findByCategory('redwood');
    expect(red).toMatchObject({
      category: 'redwood',
      price: 10,
      source: 'savoy',
    });
  });
});
