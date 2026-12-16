<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg">
  <img src="docs/logo.svg" width="112" height="112" alt="Code Scroll logo">
</picture>

<h1>Code Scroll</h1>

<p><b>Oh, just another — OpenIDEA 用の、ありふれたコードミニマップ。</b></p>

<p>
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.tr.md">Türkçe</a> · <a href="README.ru.md">Русский</a> · 日本語
</p>

<p>
  <a href="https://github.com/oh-just-another/code-scroll-openidea/releases/latest"><img src="https://img.shields.io/github/v/release/oh-just-another/code-scroll-openidea?label=version" alt="Version"></a>
  <a href="https://github.com/oh-just-another/code-scroll-openidea/actions/workflows/verify.yml"><img src="https://github.com/oh-just-another/code-scroll-openidea/actions/workflows/verify.yml/badge.svg" alt="Verify Plugin"></a>
  <img src="https://img.shields.io/badge/OpenIDEA-0.1.58%2B-4E8CFF" alt="OpenIDEA 0.1.58+">
  <img src="https://img.shields.io/badge/plugin%20API-1.21%2B-4E8CFF" alt="Plugin API 1.21+">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-111111" alt="MIT License"></a>
</p>

<p>
  <a href="#インストール">インストール</a> ·
  <a href="#ミニマップの使い方">ミニマップの使い方</a> ·
  <a href="#設定">設定</a> ·
  <a href="#ビルド">ビルド</a>
</p>

</div>

Code Scroll は [OpenIDEA](https://github.com/l0ng-ai/openidea) のエディターにミニマップを追加します。コードの横にファイル全体をエディターと同じ構文の色で表示し、問題、変更箇所、選択範囲をマークします。また、TODO コメント、リージョン、宣言、Markdown の見出しにラベルを付け、現在の表示位置を示す枠をドラッグしてスクロールできます。OpenIDEA 0.1.58 以降で動作します。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-dark.png">
  <img src="docs/screenshot-light.png" alt="TypeScript ファイルの横に表示された Code Scroll のミニマップと、表示領域を示す枠">
</picture>

Code Scroll は JetBrains IDE 向けにも[JetBrains Marketplace](https://plugins.jetbrains.com/plugin/35118-code-scroll)で提供しています（[ソースコード](https://github.com/oh-just-another/code-scroll)）。このリポジトリは OpenIDEA 版で、OpenIDEA のプラグイン API 向けに書かれています。

## インストール

**Settings › Plugins › Marketplace** を開き、**Code Scroll** を検索して **Install** をクリックします。このプラグインは [OpenIDEA のプラグインレジストリ](https://github.com/l0ng-ai/openidea-plugins)に登録されているため、更新が公開されると OpenIDEA が案内します。

パッケージを手動でインストールするには、[Releases](https://github.com/oh-just-another/code-scroll-openidea/releases) から `.oiplugin` ファイルをダウンロードし、**Settings › Plugins** を開いて歯車アイコンをクリックし、**Install Plugin from Package File…** を選びます。

インストール時、OpenIDEA はリスクの低い 2 つの権限の許可を求めます。

- **editor.read**：ミニマップを描画するために、エディターに表示されているファイルのテキスト、色、問題、折りたたみ、選択範囲、VCS の変更を読み取ります。
- **events**：Code Scroll が設定の変更を受け取り、開いているミニマップにすぐ反映します。

Code Scroll は MIT ライセンスの無料のオープンソースソフトウェアです。ネットワーク、プロセス、ファイルシステムへのアクセス権を持たず、データを収集せず、オンラインに接続することもありません。

## ミニマップの使い方

枠をドラッグするとエディターがスクロールします。マップ上のほかの場所を押すと、枠がその位置に移動し、キャレットがその行に移ります。ボタンを押している間、枠はマウスに追従します。**Shift** を押しながらクリックするとその行まで選択でき、マップ上でマウスホイールを使うとエディターと同じようにスクロールできます。

マップ上にポインターを置くと、その下のコードがマップの横のカードに表示されます。

<img src="docs/preview-dark.png" alt="Markdown ファイルのミニマップの横に表示されたコードプレビューと、マップ上でラベルが付いた見出し">

マップを右クリックすると **Hide Minimap** と **Settings…** が表示されます。マップの角にある × ボタンと **Code Scroll:
Show or Hide Minimap** アクションは、すべてのエディターでマップを非表示・表示にします。**Code Scroll: Settings** は設定を開きます。どちらのアクションも Search Everywhere から実行でき、**Settings › Keymap** でショートカットを割り当てられます。

マップはエディターのレイアウトに従います。折りたたまれたコードは場所を取らず、ソフトラップされた行はエディターと同じ行数を占めるため、枠は画面に見えている範囲と正確に一致します。Markdown ファイルでは、マップが見出しにラベルを付けます。

## 設定

すべての設定は **Settings › Plugins › Code Scroll** にあります。各オプションの下に短い説明があり、設定の検索で名前から見つけられます。変更はすぐに反映されます。設定、アクション、マップのメニューは IDE の言語に従い、OpenIDEA のインターフェースのすべての言語に対応しています。

| 設定 | デフォルト | 説明 |
|---|---|---|
| **Map** | | |
| Show the minimap | オン | すべてのテキストエディターの横にミニマップを表示します。 |
| Width | 110 px | マップの幅：60、80、110、140、180、220 px のいずれか。 |
| Scale | Lines at a fixed height | *Lines at a fixed height*：各行が Line height のピクセル数を占め、長いファイルはエディターと一緒にスクロールします。*Fit long files*：マップより高いファイルは、収まるように圧縮されます。*Fit and fill*：どのファイルもマップの高さいっぱいに表示されます。 |
| Line height | 3 px | マップ上の 1 行の高さ（1～8）。 |
| Follow folding and soft wrap | オン | 折りたたまれたコードは場所を取らず、折り返された行はエディターと同じ行数を占めます。オフにすると、どの行も 1 行分になります。 |
| Text style | Clean | *Clean* は行間を空けて均一な線で描きます。*Accurate* は文字の形に沿って描くため、大文字やアセンダー、ディセンダーが見分けられます。 |
| Syntax colors | オン | エディターと同じようにテキストに色を付けます。オフにすると、マップは単色になります。 |
| Text strength | 70 % | 背景に対するテキストの際立ち具合（20～100 %）。 |
| Text up to (lines) | 1,000,000 | これより長いファイルのマップにはテキストを表示せず、枠、問題、変更のみを表示します。 |
| No text for extensions | `ipynb` | マップにテキストを表示しないファイル拡張子（カンマ区切り）。 |
| **Navigation** | | |
| Click on the map | Jumps on press | *Jumps on press*：枠がポインターの位置に移動し、ボタンを押している間ポインターに追従します。*Jumps on release*。*Does nothing*：枠のドラッグとホイールでのみスクロールします。 |
| Click moves the caret | オン | エディターでのクリックと同様に、クリックした行にキャレットを置きます。 |
| Caret at the pointer's column | オフ | キャレットを行頭ではなく、ポインターの下の桁に置きます。 |
| Hide button | オン | ポインターがマップ上にある間、マップの角に × ボタンを表示します。 |
| **Preview** | | |
| Code preview on hover | オン | ポインターの下のコードをマップの横に表示します。 |
| Preview lines | 15 | プレビューの行数（5～41）。 |
| Preview width | 520 px | プレビューの幅（240～760 px）。 |
| Preview delay | 250 ms | ポインターを置いてからプレビューが表示されるまでの時間（0～2000 ms）。 |
| **Marks** | | |
| Errors | オン | エラーを右端にマークします。 |
| Warnings | オン | 警告をマークします。 |
| Weak warnings | オフ | 弱い警告をマークします。 |
| Problems across the whole line | オフ | 右端にマークする代わりに、問題のある行全体に色を付けます。 |
| VCS changes | オン | 追加、変更、削除された行を、エディターのガターと同じ色で左端にマークします。 |
| Selection and caret line | オン | 選択された行とキャレットのある行をマークします。 |
| Occurrences of the selected text | オン | 選択したテキスト（1 行内の 2～200 文字）を含むすべての行をマークします。 |
| **Labels** | | |
| Comment markers | オン | 下記の単語を含むコメントと、Markdown の見出しにラベルを付けます。 |
| Marker words | `TODO,FIXME,MARK,region` | コメントをラベルにする単語。大文字で書いた単語は大文字にのみ一致します。`region` と `MARK` はコメントの先頭にある場合のみ対象になります。 |
| Marker pattern | 空 | コメントラベル用の独自パターン（最大 256 文字）。リテラル、文字クラス、量指定子 1 つを使用でき、グループや選択（alternation）は使用できません。 |
| Declarations | オン | クラス、構造体、インターフェース、列挙型と、下記の 2 つのフィルターで選んだ関数にラベルを付けます。 |
| Functions by name | 空 | ラベルを付ける関数（カンマ区切り）。`*` は任意の文字列、`?` は 1 文字に一致します。空の場合、関数にはラベルを付けません。 |
| Functions by annotation | 空 | これらのアノテーションを持つ関数にのみラベルを付けます。空の場合、アノテーションは問いません。 |
| Label size | 10 | ラベルのサイズ（6～20）。 |
| **Colors** | | |
| Custom colors | オフ | オフの場合、すべての色が IDE のテーマに従います。オンの場合、下記の色を使用します。 |
| Visible area | テーマ | ファイルの表示部分を示す枠の塗りつぶし色。 |
| Visible area border | テーマ | 枠の境界線の色。 |
| Selection | テーマ | 選択された行と出現箇所のマーク。 |
| Caret line | テーマ | キャレットのある行のマーク。 |
| Marker labels | テーマ | TODO、region などのコメントラベルの色。 |
| Declaration labels | テーマ | クラスと関数のラベルの色。 |
| Visible area opacity | 15 % | 枠の塗りつぶしの不透明度。ポインターを重ねたりドラッグしたりしている間は、枠が明るくなります。 |
| Border opacity | 45 % | 枠の境界線の不透明度。 |
| Border width | 0 px | 境界線の太さ（0～8）。0 の場合、枠に境界線はありません。 |
| **Performance** | | |
| Redraw delay after typing | 120 ms | 入力後、マップがテキストを再描画するまでの待ち時間（50～2000 ms）。 |

## 既知の制限

OpenIDEA のプラグイン API では、プラグインはまだ次のことができません。

- **ドラッグによるマップのサイズ変更**：パネルの幅はプラグインのマニフェストで固定されるため、幅は設定で指定します。
- マップ上の**ブックマーク、ブレークポイント、検索結果**：API がこれらを提供しません。
- **折り返し行の改行位置**：API は 1 行が何行分を占めるかは返しますが、どこで折り返すかは返さないため、テキストはそれらの行に均等に分割されます。
- **分割エディターのもう一方の側のキャレット**：クリックでキャレットが移動するのはウィンドウのアクティブなエディターのみです。もう一方の側では、キャレットは移動せずにスクロールだけが行われます。
- **macOS と Linux でのプレビューの正確な配置**：これらの環境では OpenIDEA は WebKit 上で動作し、プラグインのページはウィンドウ内での自分の位置を知ることができません。そのため、プレビューは OpenIDEA のデフォルトレイアウトでマップがある位置に表示されます。右側にツールウィンドウを開いている場合や、分割エディターの左側では、マップから外れた位置に表示されることがあります。Windows では正確に配置されます。

クラスと関数のラベルは言語のコードモデルではなくファイルのテキストから取得するため、一般的でないレイアウトではラベルが表示されなかったり、誤ったラベルが付いたりすることがあります。ラベルはファイルの先頭 1 MB の範囲で検索されます。

## ビルド

[Bun](https://bun.sh) 1.1 以降と、`rustup` で導入した Rust が必要です。プラグインは次のコマンドでビルドします。

```sh
bun install
bun run build
```

ページは `web/` に、プラグインのコードは `dist/plugin.wasm` に出力され、フォルダーがそのまま OpenIDEA プラグインになります。試すには、`bun tools/link.ts` でフォルダーを OpenIDEA に一度リンクし、ビルドのたびに **Settings › Plugins › Installed** の Code Scroll のページで **Reload from disk** をクリックします。すでに開いているエディターは、プロジェクトウィンドウを開き直すまで以前のマップのままです。

```sh
bun run test         # ページとプラグインのコードの単体テスト
bun run check        # openidea-plugin check（プラグインのインストール時と同じチェック）
bun run e2e          # OpenIDEA のワークベンチでの E2E テスト（WebKit と Chromium）
bun run verify       # すべて実行：ビルド、型、テスト、チェック、E2E
bun run bench        # 生成したファイルでマップの描画、ラベル、検索の時間を計測
```

E2E テストには OpenIDEA のチェックアウトが必要です。`OPENIDEA_DIR` で既存のチェックアウトを指定するか、`OPENIDEA_REF` でタグまたはブランチをクローンします。`bun tools/screenshots.ts` は、OpenIDEA の開発ビルドで上記の画像を撮り直します。

## ライセンス

Code Scroll は [MIT License](LICENSE) で公開しています。プラグインは Apache License 2.0 でライセンスされた OpenIDEA プラグイン SDK をリンクしています。パッケージに含まれるサードパーティのコードとそのライセンスは [NOTICE](NOTICE) に記載しています。

バグ報告は [GitHub issues](https://github.com/oh-just-another/code-scroll-openidea/issues) または [rustam@n69.in](mailto:rustam@n69.in) へお送りください。
