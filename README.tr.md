<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg">
  <img src="docs/logo.svg" width="112" height="112" alt="Code Scroll logo">
</picture>

<h1>Code Scroll</h1>

<p><b>Oh, just another: OpenIDEA için bir kod mini haritası daha.</b></p>

<p>
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · Türkçe · <a href="README.ru.md">Русский</a> · <a href="README.ja.md">日本語</a>
</p>

<p>
  <a href="https://github.com/oh-just-another/code-scroll-openidea/releases/latest"><img src="https://img.shields.io/github/v/release/oh-just-another/code-scroll-openidea?label=version" alt="Sürüm"></a>
  <a href="https://github.com/oh-just-another/code-scroll-openidea/actions/workflows/verify.yml"><img src="https://github.com/oh-just-another/code-scroll-openidea/actions/workflows/verify.yml/badge.svg" alt="Eklenti doğrulama"></a>
  <img src="https://img.shields.io/badge/OpenIDEA-0.1.58%2B-4E8CFF" alt="OpenIDEA 0.1.58+">
  <img src="https://img.shields.io/badge/plugin%20API-1.21%2B-4E8CFF" alt="Eklenti API 1.21+">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-111111" alt="MIT Lisansı"></a>
</p>

<p>
  <a href="#kurulum">Kurulum</a> ·
  <a href="#mini-haritayı-kullanma">Mini Haritayı Kullanma</a> ·
  <a href="#ayarlar">Ayarlar</a> ·
  <a href="#derleme">Derleme</a>
</p>

</div>

Code Scroll, [OpenIDEA](https://github.com/l0ng-ai/openidea) düzenleyicilerine bir mini harita ekler. Dosyanın tamamını
düzenleyicinin sözdizimi renkleriyle kodun yanında gösterir; sorunları, değişiklikleri ve seçimi üzerinde işaretler;
TODO yorumlarını, bölgeleri, bildirimleri ve Markdown başlıklarını etiketler. Bulunduğunuz yeri gösteren çerçeveyi
sürükleyerek kaydırabilirsiniz. OpenIDEA 0.1.58 ve sonraki sürümlerde çalışır.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-dark.png">
  <img src="docs/screenshot-light.png" alt="Bir TypeScript dosyasının yanında, görünür alanın çerçevesiyle birlikte Code Scroll mini haritası">
</picture>

Code Scroll, JetBrains IDE'leri için de
[JetBrains Marketplace](https://plugins.jetbrains.com/plugin/35118-code-scroll)
üzerinde mevcuttur ([kaynak kodu](https://github.com/oh-just-another/code-scroll)). Bu depo, OpenIDEA'nın eklenti
API'si için yazılmış OpenIDEA sürümüdür.

## Kurulum

**Ayarlar › Eklentiler › Eklenti Pazarı**'nı açın, **Code Scroll**'u arayın ve **Yükle**'ye tıklayın. Eklenti
[OpenIDEA'nın eklenti kayıt deposunda](https://github.com/l0ng-ai/openidea-plugins) listelenir, bu nedenle OpenIDEA
güncellemeleri yayımlandıkça sunar.

Bir paketi kendiniz kurmak için `.oiplugin` dosyasını
[Releases](https://github.com/oh-just-another/code-scroll-openidea/releases) sayfasından indirin, **Ayarlar ›
Eklentiler**'i açın, dişli simgesine tıklayın ve **Paket Dosyasından Eklenti Yükle…** seçeneğini seçin.

Kurulum sırasında OpenIDEA, düşük riskli iki yeteneğe izin vermenizi ister:

- **editor.read**: mini harita, düzenleyicilerde gösterilen dosyaların metnini, renklerini, sorunlarını, katlamalarını,
  seçimlerini ve VCS değişikliklerini çizmek için okur.
- **events**: Code Scroll ayarları değiştiğinde bundan haberdar olur, böylece açık mini haritalar ayarları hemen
  uygular.

Code Scroll, MIT lisansı altında ücretsiz ve açık kaynaklıdır. Ağa, süreçlere veya dosya sistemine erişimi yoktur,
veri toplamaz ve hiçbir zaman çevrimiçi olmaz.

## Mini Haritayı Kullanma

Düzenleyiciyi kaydırmak için çerçeveyi sürükleyin. Haritada başka bir yere bastığınızda çerçeve oraya atlar, imleç o
satıra gider ve düğmeyi basılı tuttuğunuz sürece çerçeve fareyi izlemeye devam eder. O satıra kadar seçmek için
tıklarken **Shift** tuşunu basılı tutun; düzenleyicide olduğu gibi kaydırmak için haritanın üzerinde fare tekerleğini
kullanın.

İşaretçiyi haritanın üzerinde bekletirseniz altındaki kod, haritanın yanındaki bir kartta gösterilir.

<img src="docs/preview-dark.png" alt="Bir Markdown dosyasının mini haritasının yanında kod önizlemesi; başlıklar haritada etiketlenmiş">

**Mini Haritayı Gizle** ve **Ayarlar…** için haritaya sağ tıklayın. Haritanın köşesindeki × düğmesi ve
**Code Scroll: Mini Haritayı Göster veya Gizle** eylemi haritayı tüm düzenleyicilerde gizler ve gösterir;
**Code Scroll: Ayarlar** ayarlarını açar. Her iki eylem de Her Yerde Ara'da bulunur ve **Ayarlar › Tuş Eşlemleri**'nde bunlara kısayol atanabilir.

Harita düzenleyicinin yerleşimini izler: katlanmış kod yer kaplamaz, yumuşak kaydırılmış bir satır da düzenleyicide
olduğu kadar satır kaplar; böylece çerçeve tam olarak gördüğünüz alanı kapsar. Markdown dosyalarında harita başlıkları
etiketler.

## Ayarlar

Tüm ayarlar **Ayarlar › Eklentiler › Code Scroll** altındadır. Her seçeneğin altında kısa bir açıklama vardır, ayar
araması seçenekleri adlarıyla bulur ve değişiklikler hemen uygulanır. IDE arayüzü Türkçe olduğunda ayarlar, eylemler ve
harita menüsü de Türkçe görünür.

| Ayar | Varsayılan | Ne yapar |
|---|---|---|
| **Harita** | | |
| Mini haritayı göster | açık | Her metin düzenleyicisinin yanında mini haritayı gösterir. |
| Genişlik | 110 px | Haritanın genişliği: 60, 80, 110, 140, 180 veya 220 px. |
| Ölçek | Sabit yükseklikte satırlar | *Sabit yükseklikte satırlar*: her satır “Satır yüksekliği” kadar piksel kaplar ve uzun bir dosya düzenleyiciyle birlikte kayar. *Uzun dosyaları sığdır*: haritadan uzun bir dosya haritaya sığacak şekilde sıkıştırılır. *Sığdır ve doldur*: her dosya haritanın yüksekliğini doldurur. |
| Satır yüksekliği | 3 px | Haritada bir satırın yüksekliği, 1 ile 8 arasında. |
| Katlamayı ve yumuşak satır kaydırmayı izle | açık | Katlanmış kod yer kaplamaz, kaydırılmış bir satır da düzenleyicide olduğu kadar satır kaplar. Kapalıyken her satır bir satır kaplar. |
| Metin stili | Sade | *Sade*, satırlar arasında boşluk bırakarak düzgün çizgiler çizer. *Hassas* harflerin şekillerini izler, böylece büyük harfler ile harflerin üst ve alt uzantıları görünür. |
| Sözdizimi renkleri | açık | Metni düzenleyicinin yaptığı gibi renklendirir. Kapalıyken harita tek renktir. |
| Metin belirginliği | %70 | Metnin arka plandan ne kadar belirgin ayrıldığı, %20 ile %100 arasında. |
| Metin gösterilecek en fazla satır | 1.000.000 | Daha uzun dosyaların haritası metinsizdir: yalnızca çerçeve, sorunlar ve değişiklikler. |
| Metin gösterilmeyecek uzantılar | `ipynb` | Haritası metin göstermeyen dosya uzantıları, virgülle ayrılmış. |
| **Gezinme** | | |
| Haritaya tıklama | Basınca atlar | *Basınca atlar*: çerçeve işaretçinin altına gelir ve düğmeyi basılı tuttuğunuz sürece onu izler. *Bırakınca atlar*. *Hiçbir şey yapmaz*: yalnızca çerçeveyi sürüklemek ve tekerlek kaydırır. |
| Tıklama imleci taşır | açık | Düzenleyicideki bir tıklama gibi, imleci tıklanan satıra yerleştirir. |
| İmleç işaretçinin sütununda | kapalı | İmleci satırın başı yerine işaretçinin altındaki sütuna koyar. |
| Gizle düğmesi | açık | İşaretçi haritanın üzerindeyken köşesinde bir × düğmesi gösterir. |
| **Önizleme** | | |
| Üzerine gelince kod önizlemesi | açık | İşaretçinin altındaki kodu haritanın yanında gösterir. |
| Önizleme satırları | 15 | Önizlemedeki satır sayısı, 5 ile 41 arasında. |
| Önizleme genişliği | 520 px | Önizlemenin genişliği, 240 ile 760 px arasında. |
| Önizleme gecikmesi | 250 ms | Önizleme görünmeden önce işaretçinin ne kadar beklemesi gerektiği, 0 ile 2000 ms arasında. |
| **İşaretler** | | |
| Hatalar | açık | Hataları sağ kenarda işaretler. |
| Uyarılar | açık | Uyarıları işaretler. |
| Zayıf uyarılar | kapalı | Zayıf uyarıları işaretler. |
| Sorunları tüm satırda göster | kapalı | Sağ kenarı işaretlemek yerine sorunlu satırları renklendirir. |
| VCS değişiklikleri | açık | Eklenen, değiştirilen ve silinen satırları sol kenarda, düzenleyicinin kenar çubuğu renkleriyle işaretler. |
| Seçim ve imleç satırı | açık | Seçili satırları ve imlecin bulunduğu satırı işaretler. |
| Seçili metnin eşleşmeleri | açık | Seçili metni içeren her satırı işaretler (tek satırda 2 ile 200 karakter). |
| **Etiketler** | | |
| Yorum işaretleri | açık | Yorumları aşağıdaki sözcüklerle, Markdown başlıklarını da etiketler. |
| İşaret sözcükleri | `TODO,FIXME,MARK,region` | Bir yorumu etikete dönüştüren sözcükler. Büyük harfle yazılmış bir sözcük yalnızca büyük harfle eşleşir. `region` ve `MARK` yalnızca bir yorumun başında sayılır. |
| İşaret kalıbı | boş | Yorum etiketleri için kendi deseniniz, en fazla 256 karakter: sabit karakterler, karakter sınıfları ve tek bir niceleyici; gruplar veya alternatifler olmadan. |
| Bildirimler | açık | Sınıfları, yapıları (struct), arayüzleri ve enum'ları ve aşağıdaki iki filtrenin seçtiği fonksiyonları etiketler. |
| Ada göre fonksiyonlar | boş | Etiketlenecek fonksiyonlar, virgülle ayrılmış. `*` herhangi bir metinle, `?` tek bir karakterle eşleşir. Boşken hiçbir fonksiyon etiketlenmez. |
| Anotasyona göre fonksiyonlar | boş | Yalnızca bu anotasyonlara sahip fonksiyonları etiketler. Boşken anotasyonun önemi yoktur. |
| Etiket boyutu | 10 | Etiketlerin boyutu, 6 ile 20 arasında. |
| **Renkler** | | |
| Özel renkler | kapalı | Kapalıyken tüm renkler IDE temasını izler. Açıkken aşağıdaki renkler kullanılır. |
| Görünür alan | tema | Dosyanın görünür kısmını gösteren çerçevenin dolgusu. |
| Görünür alan kenarlığı | tema | Çerçeve kenarlığının rengi. |
| Seçim | tema | Seçili satırların ve eşleşmelerin işaretleri. |
| İmleç satırı | tema | İmlecin bulunduğu satırın işareti. |
| İşaret etiketleri | tema | TODO, region ve diğer yorum etiketlerinin rengi. |
| Bildirim etiketleri | tema | Sınıf ve fonksiyon etiketlerinin rengi. |
| Görünür alan opaklığı | %15 | Çerçeve dolgusunun opaklığı. Üzerine geldiğinizde veya sürüklediğinizde çerçeve parlaklaşır. |
| Kenarlık opaklığı | %45 | Çerçeve kenarlığının opaklığı. |
| Kenarlık genişliği | 0 px | Kenarlığın kalınlığı, 0 ile 8 arasında. 0'da çerçevenin kenarlığı yoktur. |
| **Performans** | | |
| Yazdıktan sonra yeniden çizim gecikmesi | 120 ms | Yazdıktan sonra haritanın metni yeniden çizmeden önce ne kadar beklediği, 50 ile 2000 ms arasında. |

## Bilinen Sınırlamalar

OpenIDEA'nın eklenti API'si bir eklentinin şunları yapmasına henüz izin vermiyor:

- **Haritayı sürükleyerek yeniden boyutlandırma**: bir panelin genişliği eklentinin manifest dosyasında sabitlenir, bu
  yüzden genişlik bir ayardır.
- Haritada **yer imleri, kesme noktaları ve arama sonuçları**: API bunları bildirmez.
- **Kaydırılmış bir satırın nereden bölündüğü**: API bir satırın kaç satır kapladığını söyler ama nereden bölündüğünü
  söylemez, bu yüzden metni satırlarına eşit olarak dağıtılır.
- **Bölünmüş düzenleyicinin diğer tarafındaki imleç**: tıklama imleci yalnızca pencerenin etkin düzenleyicisinde
  taşır; diğer tarafta imleci taşımadan kaydırır.
- **Önizlemeyi macOS ve Linux'ta tam olarak konumlandırma**: orada OpenIDEA WebKit üzerinde çalışır ve bir eklentinin
  sayfası pencerede nerede olduğunu öğrenemez, bu yüzden önizleme, haritanın OpenIDEA'nın varsayılan yerleşiminde
  durduğu yere göre konumlanır. Sağda bir araç penceresi açıkken veya bölünmüş bir düzenleyicinin sol tarafında
  haritanın dışına düşebilir. Windows'ta tam olarak konumlandırılır.

Sınıf ve fonksiyon etiketleri dilin kod modelinden değil, dosyanın metninden çıkarılır; bu nedenle alışılmadık bir
düzen bir etiketi gizleyebilir veya yanlış bir etiket ekleyebilir. Etiketler bir dosyanın ilk megabaytında aranır.

## Derleme

[Bun](https://bun.sh) 1.1 veya sonrası ve `rustup` ile Rust gerekir. Eklentiyi şu komutlarla derleyin:

```sh
bun install
bun run build
```

Sayfa `web/` klasörüne, eklentinin kodu `dist/plugin.wasm` dosyasına gider; klasör artık bir OpenIDEA eklentisidir.
Denemek için klasörü `bun tools/link.ts` ile OpenIDEA'nıza bir kez bağlayın, ardından her derlemeden sonra
**Ayarlar › Eklentiler › Yüklü** altında Code Scroll sayfasındaki **Diskten yeniden yükle**'ye tıklayın. Zaten açık
olan bir düzenleyici, proje penceresini yeniden açana kadar eski haritasını korur.

```sh
bun run test         # sayfanın ve eklenti kodunun birim testleri
bun run check        # eklentinin kurulumdaki gibi openidea-plugin check ile denetlenmesi
bun run e2e          # OpenIDEA'nın çalışma ortamında, WebKit ve Chromium'da uçtan uca testler
bun run verify       # hepsi: derleme, tipler, testler, denetim, uçtan uca
bun run bench        # haritanın çizimi, etiketleri ve aramalarının üretilmiş dosyalarda süre ölçümü
```

Uçtan uca testler bir OpenIDEA çalışma kopyası gerektirir: `OPENIDEA_DIR` bir kopyayı gösterir ya da `OPENIDEA_REF`
bir etiketi veya dalı klonlar. `bun tools/screenshots.ts`, yukarıdaki görselleri OpenIDEA'nın bir geliştirme
derlemesinde yeniden çeker.

## Lisans

Code Scroll, [MIT Lisansı](LICENSE) altında yayımlanmıştır. Eklenti, Apache License 2.0 ile lisanslanan OpenIDEA
eklenti SDK'sını bağlar; [NOTICE](NOTICE) dosyası paketteki üçüncü taraf kodlarını ve lisanslarını listeler.

Hata bildirimleri [GitHub issues](https://github.com/oh-just-another/code-scroll-openidea/issues) adresine veya
[rustam@n69.in](mailto:rustam@n69.in) adresine gönderilebilir.
