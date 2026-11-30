/** STOCK-ROOT-001 / ROOT-T03 — bancos públicos (§4.5 v1.2). Sem rede: respostas no formato real. */

import {
  askBank,
  bankUrl,
  codeForBank,
  offImage,
  parseOff,
  parseOpenFda,
  parsePackage,
  parseUpcItemDb,
} from '@/lib/scan-banks'

const COKE = '00049000006346' // UPC-A 049000006346
const NUTELLA = '03017620422003' // EAN-13 3017620422003
const DRUG = '00300450449054' // UPC-A 300450449054

describe('codeForBank', () => {
  it('13 dígitos para OFF e UPCitemdb; 12 para openFDA', () => {
    expect(codeForBank(NUTELLA, 'OFF')).toBe('3017620422003')
    expect(codeForBank(COKE, 'UPCITEMDB')).toBe('0049000006346')
    expect(codeForBank(DRUG, 'OPENFDA')).toBe('300450449054')
  })
  it('código de caixa (14 sem zero na frente) vai inteiro', () => {
    expect(codeForBank('10049000006343', 'OFF')).toBe('10049000006343')
  })
})

describe('bankUrl', () => {
  it('OFF pede só os campos usados', () => {
    expect(bankUrl('OFF', NUTELLA)).toMatch(/^https:\/\/world\.openfoodfacts\.org\/api\/v2\/product\/3017620422003\.json\?fields=.*image_front_url/)
  })
  it('openFDA procura o UPC com 12 e com 13 dígitos; chave opcional vai antes da busca', () => {
    const u = bankUrl('OPENFDA', DRUG)
    expect(decodeURIComponent(u)).toContain('openfda.upc:("300450449054" OR "0300450449054")')
    expect(bankUrl('OPENFDA', DRUG, { OPENFDA_API_KEY: 'k' })).toMatch(/label\.json\?api_key=k&search=/)
  })
  it('UPCitemdb no plano grátis', () => {
    expect(bankUrl('UPCITEMDB', COKE)).toBe('https://api.upcitemdb.com/prod/trial/lookup?upc=0049000006346')
  })
})

describe('parsePackage', () => {
  it.each([
    ['1 kg', { qty: 1, unit: 'kg' }],
    ['500g', { qty: 500, unit: 'g' }],
    ['1,5 L', { qty: 1.5, unit: 'L' }],
    ['16.9 fl oz', { qty: 16.9, unit: 'fl oz' }],
    ['16.9 FL. OZ', { qty: 16.9, unit: 'fl oz' }],
    ['12 oz', { qty: 12, unit: 'oz' }],
    ['2 lbs', { qty: 2, unit: 'lb' }],
    ['1 gallon', { qty: 1, unit: 'gal' }],
    ['33 cl', { qty: 33, unit: 'cl' }],
    ['250 mg', { qty: 0.25, unit: 'g' }],
    ['6 x 500 ml', { qty: 3000, unit: 'ml' }],
    ['3 × 150 g', { qty: 450, unit: 'g' }],
    ['16.9 fl oz, 24 count', { qty: 405.6, unit: 'fl oz' }],
    ['Water 16.9 fl oz (Pack of 24)', { qty: 16.9, unit: 'fl oz' }],
    ['24 ct', { qty: 24, unit: 'un' }],
    ['AA Batteries, 8-pack', { qty: 8, unit: 'un' }],
    ['1,000 g', { qty: 1000, unit: 'g' }],
  ])('%s', (text, expected) => {
    expect(parsePackage(text)).toEqual(expected)
  })
  it('nada reconhecível → null', () => {
    expect(parsePackage('Flashlight LED')).toBeNull()
    expect(parsePackage('')).toBeNull()
    expect(parsePackage(null)).toBeNull()
    expect(parsePackage('0 g')).toBeNull()
  })
  it('"gal" não engole "galeto"; "g" não engole "grande"', () => {
    expect(parsePackage('2 galetos')).toBeNull()
    expect(parsePackage('3 grandes')).toBeNull()
  })
})

describe('offImage', () => {
  it('só https em *.openfoodfacts.org', () => {
    expect(offImage('https://images.openfoodfacts.org/images/products/301/762/042/2003/front_en.633.400.jpg')).toMatch(/^https:\/\/images\.openfoodfacts\.org\//)
    expect(offImage('http://images.openfoodfacts.org/x.jpg')).toBeNull()
    expect(offImage('https://openfoodfacts.org.evil.com/x.jpg')).toBeNull()
    expect(offImage('https://example.com/x.jpg')).toBeNull()
    expect(offImage('not a url')).toBeNull()
  })
})

describe('parseOff', () => {
  const base = {
    code: '3017620422003',
    status: 1,
    status_verbose: 'product found',
    product: {
      product_name: 'Nutella',
      product_name_pt: '',
      brands: 'Nutella,Ferrero',
      product_quantity: 400,
      product_quantity_unit: 'g',
      quantity: '400 g',
      categories_tags: ['en:spreads', 'en:sweet-spreads'],
      image_front_url: 'https://images.openfoodfacts.org/images/products/301/762/042/2003/front_en.633.400.jpg',
    },
  }
  it('produto completo', () => {
    expect(parseOff(base)).toEqual({
      source: 'OFF',
      name: 'Nutella',
      brand: 'Nutella',
      genericName: null,
      packageQty: 400,
      packageUnit: 'g',
      categories: ['en:spreads', 'en:sweet-spreads'],
      isMedicine: false,
      imageUrl: base.product.image_front_url,
      imageCredit: 'Open Food Facts (CC BY-SA)',
    })
  })
  it('nome em português vem primeiro', () => {
    expect(parseOff({ ...base, product: { ...base.product, product_name_pt: 'Creme de avelã' } })?.name).toBe('Creme de avelã')
  })
  it('product_quantity em texto; sem ele, lê "quantity"', () => {
    expect(parseOff({ ...base, product: { ...base.product, product_quantity: '1.5', product_quantity_unit: 'ml' } }))
      .toMatchObject({ packageQty: 1.5, packageUnit: 'ml' })
    const rest: Record<string, unknown> = { ...base.product }
    delete rest.product_quantity
    delete rest.product_quantity_unit
    expect(parseOff({ ...base, product: { ...rest, quantity: '6 x 330 ml' } })).toMatchObject({ packageQty: 1980, packageUnit: 'ml' })
  })
  it('foto fora do domínio do OFF não entra, nem o crédito', () => {
    expect(parseOff({ ...base, product: { ...base.product, image_front_url: 'https://cdn.example.com/x.jpg' } }))
      .toMatchObject({ imageUrl: null, imageCredit: null })
  })
  it('sem nome, ou "product not found" → null', () => {
    expect(parseOff({ ...base, product: { brands: 'X' } })).toBeNull()
    expect(parseOff({ status: 0, status_verbose: 'product not found' })).toBeNull()
    expect(parseOff({ ...base, status: 0 })).toBeNull()
    expect(parseOff(null)).toBeNull()
  })
})

describe('parseOpenFda', () => {
  const label = {
    meta: { results: { total: 1 } },
    results: [{
      openfda: {
        brand_name: ['Tylenol Extra Strength'],
        generic_name: ['ACETAMINOPHEN'],
        manufacturer_name: ['Kenvue Brands LLC'],
        product_type: ['HUMAN OTC DRUG'],
        route: ['ORAL'],
        upc: ['0300450449054'],
      },
    }],
  }
  it('sempre remédio, sem foto e sem embalagem', () => {
    expect(parseOpenFda(label)).toEqual({
      source: 'OPENFDA',
      name: 'Tylenol Extra Strength',
      brand: 'Kenvue Brands LLC',
      genericName: 'ACETAMINOPHEN',
      packageQty: null,
      packageUnit: null,
      categories: ['HUMAN OTC DRUG', 'ORAL'],
      isMedicine: true,
      imageUrl: null,
      imageCredit: null,
    })
  })
  it('sem marca usa o genérico; sem nada → null', () => {
    expect(parseOpenFda({ results: [{ openfda: { generic_name: ['IBUPROFEN'] } }] })?.name).toBe('IBUPROFEN')
    expect(parseOpenFda({ results: [{ openfda: {} }] })).toBeNull()
    expect(parseOpenFda({ results: [] })).toBeNull()
    expect(parseOpenFda({ error: { code: 'NOT_FOUND' } })).toBeNull()
  })
})

describe('parseUpcItemDb', () => {
  const resp = {
    code: 'OK',
    total: 1,
    offset: 0,
    items: [{
      ean: '0049000006346',
      title: 'Coca-Cola Classic Soda 12 fl oz, 12 count',
      brand: 'Coca-Cola',
      category: 'Food, Beverages & Tobacco > Beverages > Soda',
      size: '',
      images: ['https://i5.walmartimages.com/x.jpg'],
    }],
  }
  it('tamanho pelo título quando não há "size"; nunca a foto', () => {
    expect(parseUpcItemDb(resp)).toEqual({
      source: 'UPCITEMDB',
      name: 'Coca-Cola Classic Soda 12 fl oz, 12 count',
      brand: 'Coca-Cola',
      genericName: null,
      packageQty: 144,
      packageUnit: 'fl oz',
      categories: ['Food, Beverages & Tobacco > Beverages > Soda'],
      isMedicine: false,
      imageUrl: null,
      imageCredit: null,
    })
  })
  it('"size" vem antes do título', () => {
    expect(parseUpcItemDb({ items: [{ ...resp.items[0], size: '1 gal' }] })).toMatchObject({ packageQty: 1, packageUnit: 'gal' })
  })
  it('lista vazia → null', () => {
    expect(parseUpcItemDb({ code: 'OK', total: 0, items: [] })).toBeNull()
  })
})

describe('askBank', () => {
  const ok = (body: unknown, status = 200) => async () =>
    ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response

  it('FOUND com o produto lido', async () => {
    const r = await askBank('OFF', NUTELLA, ok({ status: 1, product: { product_name: 'Nutella' } }))
    expect(r).toMatchObject({ status: 'FOUND', product: { source: 'OFF', name: 'Nutella' } })
  })
  it('envia User-Agent do EOS', async () => {
    const f = jest.fn(ok({ status: 0 }))
    await askBank('OFF', NUTELLA, f as unknown as typeof fetch)
    const init = (f.mock.calls[0] as unknown[])[1] as RequestInit
    expect((init.headers as Record<string, string>)['User-Agent']).toMatch(/^EOS Emergency Operating System\/1\.0 \(\+https:/)
  })
  it('404 e resposta sem produto → NOT_FOUND; outro 4xx também', async () => {
    expect(await askBank('OPENFDA', DRUG, ok({ error: { code: 'NOT_FOUND' } }, 404))).toEqual({ status: 'NOT_FOUND' })
    expect(await askBank('OFF', NUTELLA, ok({ status: 0 }))).toEqual({ status: 'NOT_FOUND' })
    expect(await askBank('UPCITEMDB', COKE, ok({ code: 'INVALID_UPC' }, 400))).toEqual({ status: 'NOT_FOUND' })
  })
  it('429 → LIMITED', async () => {
    expect(await askBank('UPCITEMDB', COKE, ok({ code: 'EXCEED_LIMIT' }, 429))).toEqual({ status: 'LIMITED' })
  })
  it('5xx, erro de rede, tempo esgotado e JSON inválido → UNAVAILABLE', async () => {
    expect(await askBank('OFF', NUTELLA, ok({}, 503))).toEqual({ status: 'UNAVAILABLE' })
    expect(await askBank('OFF', NUTELLA, (async () => { throw new Error('ECONNRESET') }) as unknown as typeof fetch)).toEqual({ status: 'UNAVAILABLE' })
    const bad = (async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('x') } })) as unknown as typeof fetch
    expect(await askBank('OFF', NUTELLA, bad)).toEqual({ status: 'UNAVAILABLE' })
  })
})
