# ScoreLite

MuseScore PC版などから書き出した MusicXML (`.mxl` / `.musicxml` / `.xml`) を、スマートフォンのブラウザ上で快適に閲覧・パート練習できる軽量Webアプリ（PWA）です。

公開URL: https://popotogis.github.io/scorelite/

## 主な機能

- **MusicXML / MXL 読み込み＆オフライン保存**: 端末内の楽譜を読み込むとブラウザ内（IndexedDB）に保存され、次回から一覧ですぐ開けます。ドラッグ＆ドロップにも対応しています。
- **パートミキサー**: 各パートの音量調整（0〜150%）、ミュート（M）、ソロ（S）、譜面上の表示・非表示切替ができます。
- **オフライン音源＆ドラム鳴らし分け**: ピアノ / ソフトパッド / 純音（ピッチ確認用）の切替に加え、パーカッション譜面（キック・スネア・ハイハット・タム・シンバル等）を個別に合成して再生します。
- **テンポ・区間ループ・メトロノーム・事前カウント**: 50〜150%のテンポ変更、小節範囲ループ、音量調整付きメトロノーム、再生前の事前カウントに対応しています。
- **タップによる小節ジャンプ＆カーソル追従**: 譜面をタップした小節から即再生でき、再生位置に合わせてカーソルが自動追従します。

## ローカル起動

```powershell
npm install
npm run dev
```

同じWi-Fi内のスマートフォンから確認する場合は `--host` を付けて起動します。

```powershell
npm run dev -- --host
```

※ローカル開発時のみ、プロジェクトルート直下の `MusicXML/` フォルダに置いた `.mxl` / `.musicxml` / `.xml` を自動検出してデフォルト表示します（`MusicXML/` は `.gitignore` 対象で、本番ビルドには含まれません）。

## GitHub Pages への公開

`.github/workflows/deploy.yml` により、`main` ブランチへプッシュすると自動でビルド・デプロイされます。
GitHubリポジトリの **Settings → Pages → Build and deployment → Source** を **GitHub Actions** に設定してください。
