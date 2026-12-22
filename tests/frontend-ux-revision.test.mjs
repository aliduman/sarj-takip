import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultDetailCurrent,
  foldSearchText,
  searchStationsByQuery,
  summarizeBrandCheckins,
} from '../src/lib/filters.mjs';
import {
  defaultConnectorForStation,
  formatCalendarRange,
  groupStationSockets,
} from '../src/lib/format.mjs';
import { chargeFormError, ISSUE_REASONS } from '../src/lib/charge-form.mjs';

const SEARCH_STATIONS = [
  { stationNo: 'zes-1', name: 'Park Türk Kadıköy', networkBrand: 'ZES', address: 'Kadıköy' },
  { stationNo: 'museum', name: 'Uluhanlar Cezaevi Müzesi', networkBrand: 'NEVA ŞARJ', address: 'Ankara' },
  { stationNo: 'izmir', name: 'İzmir Konak Hub', networkBrand: 'eşarj', address: 'Konak, İzmir' },
  { stationNo: 'trugo', name: 'Göztepe Şehir Hastanesi', networkBrand: 'Trugo', address: 'Kadıköy' },
];

describe('istasyon arama eşleştirme', () => {
  it('ZES araması operatör adını bulur, Müzesi kelimesine takılmaz', () => {
    const list = searchStationsByQuery(SEARCH_STATIONS, 'ZES');
    assert.deepEqual(
      list.map((item) => item.stationNo),
      ['zes-1'],
    );
  });

  it('Türkçe karakterleri normalize ederek İzmir / izmir eşler', () => {
    assert.equal(foldSearchText('İzmir'), foldSearchText('izmir'));
    assert.equal(foldSearchText('Şarj'), foldSearchText('sarj'));
    const list = searchStationsByQuery(SEARCH_STATIONS, 'izmir');
    assert.equal(list[0].stationNo, 'izmir');
  });

  it('operatör adı eşleşmesini istasyon adı eşleşmesinden öne alır', () => {
    const stations = [
      { stationNo: 'name-hit', name: 'Trugo Yanı Büfe', networkBrand: 'Yerel', address: 'Kadıköy' },
      { stationNo: 'brand-hit', name: 'Göztepe Şehir Hastanesi', networkBrand: 'Trugo', address: 'Kadıköy' },
    ];
    const list = searchStationsByQuery(stations, 'trugo');
    assert.deepEqual(
      list.map((item) => item.stationNo),
      ['brand-hit', 'name-hit'],
    );
  });

  it('kelime başı eşleşmesi kullanır, kelime ortası rastgele parçayı elemez', () => {
    const list = searchStationsByQuery(SEARCH_STATIONS, 'park');
    assert.deepEqual(
      list.map((item) => item.stationNo),
      ['zes-1'],
    );
    assert.equal(searchStationsByQuery(SEARCH_STATIONS, 'uze').length, 0);
  });

  it('boş sorguda tüm istasyonları bırakır, eşleşme yoksa boş dizi döner', () => {
    assert.equal(searchStationsByQuery(SEARCH_STATIONS, '').length, 4);
    assert.equal(searchStationsByQuery(SEARCH_STATIONS, 'xyzqwe').length, 0);
  });
});

describe('varsayılan soket seçimi', () => {
  it('yalnızca AC olan istasyonda AC Type 2 seçer', () => {
    assert.equal(
      defaultConnectorForStation({ hasAc: true, hasDc: false }, { sockets: 'DC CCS + AC Type 2' }),
      'AC_TYPE2',
    );
  });

  it('yalnızca DC CCS olan istasyonda DC CCS seçer', () => {
    assert.equal(defaultConnectorForStation({ hasAc: false, hasDc: true }, { sockets: 'AC Type 2' }), 'DC_CCS');
  });

  it('istasyonda yalnızca CHAdeMO varsa CHAdeMO seçer', () => {
    assert.equal(
      defaultConnectorForStation(
        {
          hasAc: false,
          hasDc: true,
          sockets: [{ connectorType: 'DC_CHADEMO', powerKw: 50 }],
        },
        { sockets: 'DC CCS' },
      ),
      'DC_CHADEMO',
    );
  });

  it('karma istasyonda aracın soketine uyar', () => {
    assert.equal(
      defaultConnectorForStation({ hasAc: true, hasDc: true }, { sockets: 'AC Type 2' }),
      'AC_TYPE2',
    );
  });
});

describe('şarj formu doğrulama', () => {
  it('sorunsuz kayıt için kWh ve fiyat ister', () => {
    assert.equal(chargeFormError({ energy: '', price: '', status: 'success' }), 'kWh ve Fiyat (TL) gerekli');
    assert.equal(chargeFormError({ energy: '22', price: '', status: 'success' }), 'kWh ve Fiyat (TL) gerekli');
  });

  it('alanlar dolunca uyarıyı kaldırır', () => {
    assert.equal(chargeFormError({ energy: '22', price: '148', status: 'success' }), '');
    assert.equal(chargeFormError({ energy: '22,5', price: '148,50', status: 'success' }), '');
  });

  it('sorun bildirirken kWh ve TL boş bırakılabilir', () => {
    assert.equal(chargeFormError({ energy: '', price: '', status: 'issue' }), '');
  });

  it('sorun nedenlerini tek dokunuş seçenekleri olarak tanımlar', () => {
    assert.deepEqual(
      ISSUE_REASONS.map((item) => item.label),
      ['Arıza', 'QR/uygulama hatası', 'Yer dolu', 'Düşük güç'],
    );
  });
});

describe('takvim tarih formatı', () => {
  it('aralığı Türkçe gün ay yıl olarak yazar', () => {
    assert.equal(formatCalendarRange('2026-12-21', '2026-12-23'), '21 Ara 2026 – 23 Ara 2026');
  });

  it('tek günü de Türkçe biçimde yazar', () => {
    assert.equal(formatCalendarRange('2026-12-21', '2026-12-21'), '21 Ara 2026');
  });
});

describe('istasyon detay varsayılanı ve özetler', () => {
  it('istasyon detayı Tümü ile açılır, pin tipi kayıt gizlemez', () => {
    assert.equal(defaultDetailCurrent(), 'all');
  });

  it('marka özetini sorunsuz / sorun sayılarıyla üretir', () => {
    const summary = summarizeBrandCheckins([
      { vehicleBrand: 'Togg', status: 'success' },
      { vehicleBrand: 'Togg', status: 'success' },
      { vehicleBrand: 'Togg', status: 'success' },
      { vehicleBrand: 'Togg', status: 'issue' },
      { vehicleBrand: 'Tesla', status: 'success' },
    ]);
    assert.equal(summary[0].label, 'Togg: 3 sorunsuz, 1 sorun');
    assert.equal(summary[1].label, 'Tesla: 1 sorunsuz');
  });

  it('soketleri tip, kW ve adet olarak gruplar', () => {
    const groups = groupStationSockets({
      sockets: [
        { connectorType: 'DC_CCS', socketType: 'DC', powerKw: 180 },
        { connectorType: 'DC_CCS', socketType: 'DC', powerKw: 180 },
        { connectorType: 'AC_TYPE2', socketType: 'AC', powerKw: 22 },
      ],
    });
    assert.deepEqual(groups, [
      { connectorType: 'DC_CCS', kind: 'dc', powerKw: 180, count: 2, label: 'DC CCS · 180 kW · 2 soket' },
      { connectorType: 'AC_TYPE2', kind: 'ac', powerKw: 22, count: 1, label: 'AC Type 2 · 22 kW · 1 soket' },
    ]);
  });
});
