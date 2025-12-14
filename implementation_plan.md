# クライアントサイドAI搭載CSVインポートWebサービス

React + TypeScriptで構築する、顧客情報をCSVファイルからインポートする、インテリジェントなクライアントサイドデータ解析・検証・修正機能を備えたモダンなWebアプリケーション。

## 技術スタック

### フロントエンド
- **React 18+**: UIコンポーネントとステート管理
- **TypeScript**: 型安全性と開発効率の向上
- **Vite**: 高速な開発サーバーとビルドツール

### スタイリング
- **CSS Modules** または **Styled Components**: コンポーネントスコープのスタイリング
- **Google Fonts (Inter)**: モダンなタイポグラフィ

### ライブラリ
- **PapaParse**: CSVファイルのパース
- **React Hook Form**: フォーム管理（列マッピングなど）

## クライアントサイドAI選択肢

### 提案1: **Transformers.js v3** (推奨 - 高度なAI機能が必要な場合)

**特徴:**
- Hugging Faceの最新ライブラリ（2024年10月リリース）
- WebGPU対応で最大100倍高速化
- 自然言語処理、テキスト分類、名前付きエンティティ認識が可能
- 事前学習済みモデルを使用可能

**適用例:**
- 住所の正規化（「東京都渋谷区」→ 構造化データ）
- 顧客名の表記ゆれ検出
- メールアドレスや電話番号の文脈理解
- データの意味的な検証

**メリット:**
- 高度なAI機能で複雑なデータ修正が可能
- 継続的に改善される事前学習モデル

**デメリット:**
- 初回ロード時にモデルダウンロードが必要（数MB〜数十MB）
- 比較的重い処理

**インストール:**
```bash
npm install @xenova/transformers
```

---

### 提案2: **ONNX Runtime Web** (推奨 - カスタムモデルを使いたい場合)

**特徴:**
- Microsoft製のONNXモデル実行環境
- WebGPU/WebGL対応でGPUアクセラレーション
- カスタム学習モデルを使用可能
- 軽量で高速

**適用例:**
- 独自の顧客データパターンで学習したモデル
- 業界特有のデータ形式の検証
- カスタム分類モデル

**メリット:**
- 自社データで学習したモデルを使用可能
- 高いパフォーマンス

**デメリット:**
- モデルの学習・変換が必要
- 初期セットアップが複雑

**インストール:**
```bash
npm install onnxruntime-web
```

---

### 提案3: **ルールベースAI** (推奨 - シンプルで高速な実装)

**特徴:**
- JavaScriptの正規表現とヒューリスティックアルゴリズム
- 外部ライブラリ不要
- 即座に動作、ダウンロード不要
- 完全にカスタマイズ可能

**適用例:**
- 電話番号フォーマット検証・修正
- メールアドレス検証
- 日付フォーマット正規化
- 全角/半角変換
- 必須項目チェック
- 一意性検証

**メリット:**
- 軽量で高速
- 予測可能な動作
- デバッグが容易
- プライバシー完全保護

**デメリット:**
- 複雑なパターン認識には限界
- ルールの手動メンテナンスが必要

**実装例:**
```typescript
// 電話番号の正規化
function normalizePhoneNumber(phone: string): string {
  // 全角→半角
  const halfWidth = phone.replace(/[０-９]/g, (s) => 
    String.fromCharCode(s.charCodeAt(0) - 0xFEE0)
  );
  // ハイフン追加
  return halfWidth.replace(/(\d{3})(\d{4})(\d{4})/, '$1-$2-$3');
}
```

---

## 推奨アプローチ

**提案3（ルールベースAI）を推奨します。**

**理由:**
1. **要件に最適**: 要件定義書の修正内容（フォーマット検証、全角→半角変換、ハイフン補完など）はすべてルールベースで実装可能
2. **高速**: モデルダウンロード不要で即座に動作
3. **プライバシー**: 完全にオフラインで動作
4. **保守性**: TypeScriptで型安全に実装でき、ビジネスロジックが明確
5. **拡張性**: 必要に応じて後からTransformers.jsなどを追加可能

## ユーザー確認事項

> [!IMPORTANT]
> この実装は**クライアントサイドのみ**で処理を行います。外部APIやサーバーサイドのAIサービスは使用しません。すべてのデータ解析と修正はブラウザ内で実行されます。

> [!NOTE]
> **ルールベースAI**を推奨していますが、より高度なAI機能が必要な場合は**Transformers.js**の採用も検討できます。どちらを採用するかご確認ください。

## 提案する変更内容

### プロジェクト構造

```
csv-import2/
├── public/
├── src/
│   ├── components/          # Reactコンポーネント
│   │   ├── FileUpload.tsx
│   │   ├── ColumnMapping.tsx
│   │   ├── DataReview.tsx
│   │   ├── ErrorExport.tsx
│   │   └── ProgressIndicator.tsx
│   ├── services/            # ビジネスロジック
│   │   ├── csvParser.ts
│   │   ├── aiAnalyzer.ts
│   │   └── dataValidator.ts
│   ├── types/               # TypeScript型定義
│   │   └── customer.ts
│   ├── hooks/               # カスタムフック
│   │   └── useImportFlow.ts
│   ├── styles/              # スタイル
│   │   └── global.css
│   ├── App.tsx
│   └── main.tsx
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

### 主要ファイル

#### [NEW] [package.json](file:///Users/katsutoshimatsumoto/Documents/Code/csv-import2/package.json)
プロジェクト依存関係:
- React 18+
- TypeScript
- Vite
- PapaParse
- (オプション) @xenova/transformers

#### [NEW] [src/types/customer.ts](file:///Users/katsutoshimatsumoto/Documents/Code/csv-import2/src/types/customer.ts)
顧客データの型定義:
- CustomerData インターフェース
- ValidationResult 型
- ColumnMapping 型

#### [NEW] [src/services/csvParser.ts](file:///Users/katsutoshimatsumoto/Documents/Code/csv-import2/src/services/csvParser.ts)
CSVパース機能:
- PapaParseを使用したファイル読み込み
- ヘッダー検出
- データ構造の正規化

#### [NEW] [src/services/aiAnalyzer.ts](file:///Users/katsutoshimatsumoto/Documents/Code/csv-import2/src/services/aiAnalyzer.ts)
AI解析エンジン（ルールベース）:
- 列マッピング自動検出
- データ検証ルール
- 自動修正ロジック:
  - 全角→半角変換
  - 電話番号フォーマット
  - 日付正規化
  - メールアドレス検証

#### [NEW] [src/services/dataValidator.ts](file:///Users/katsutoshimatsumoto/Documents/Code/csv-import2/src/services/dataValidator.ts)
フィールド検証:
- 必須項目チェック
- 一意性検証（顧客番号、LINE ID）
- フォーマット検証（メール、電話、日付）
- 値の妥当性チェック

#### [NEW] [src/components/FileUpload.tsx](file:///Users/katsutoshimatsumoto/Documents/Code/csv-import2/src/components/FileUpload.tsx)
ファイルアップロードコンポーネント:
- ドラッグ&ドロップUI（日本語）
- ファイル選択ボタン
- プレビュー表示

#### [NEW] [src/components/ColumnMapping.tsx](file:///Users/katsutoshimatsumoto/Documents/Code/csv-import2/src/components/ColumnMapping.tsx)
列マッピングコンポーネント:
- AI推測結果の表示
- 手動調整インターフェース
- マッピングプレビュー

#### [NEW] [src/components/DataReview.tsx](file:///Users/katsutoshimatsumoto/Documents/Code/csv-import2/src/components/DataReview.tsx)
データレビューコンポーネント:
- AI修正提案の表示
- 行ごとの承認/拒否
- 一括操作
- エラー詳細表示

#### [NEW] [src/components/ErrorExport.tsx](file:///Users/katsutoshimatsumoto/Documents/Code/csv-import2/src/components/ErrorExport.tsx)
エラーエクスポートコンポーネント:
- 除外行のサマリー
- エラー理由付きCSVダウンロード

#### [NEW] [src/hooks/useImportFlow.ts](file:///Users/katsutoshimatsumoto/Documents/Code/csv-import2/src/hooks/useImportFlow.ts)
インポートフロー管理カスタムフック:
- ステート管理
- ステップ遷移ロジック
- データ処理パイプライン

#### [NEW] [src/App.tsx](file:///Users/katsutoshimatsumoto/Documents/Code/csv-import2/src/App.tsx)
メインアプリケーション:
- ルーティング
- ステップ表示
- グローバルステート

#### [NEW] [src/styles/global.css](file:///Users/katsutoshimatsumoto/Documents/Code/csv-import2/src/styles/global.css)
グローバルスタイル:
- ダークモード対応カラーパレット
- グラスモーフィズム
- アニメーション
- レスポンシブデザイン

## 検証計画

### 開発環境セットアップ

1. **プロジェクト初期化**
   ```bash
   cd /Users/katsutoshimatsumoto/Documents/Code/csv-import2
   npm create vite@latest . -- --template react-ts
   npm install
   npm install papaparse
   npm install --save-dev @types/papaparse
   ```

2. **開発サーバー起動**
   ```bash
   npm run dev
   ```

### 手動検証

1. **ファイルアップロード**
   - サンプルCSVファイル作成（意図的なエラーを含む）
   - ドラッグ&ドロップ機能のテスト
   - ファイル選択ボタンのテスト

2. **AI解析**
   - 列マッピング自動検出の検証
   - データ検証（無効なメール、全角数字、電話番号など）
   - AI修正提案の表示確認

3. **列マッピング**
   - 手動調整機能のテスト
   - 異なる列順序のCSVでのテスト

4. **レビューインターフェース**
   - 行の承認/拒否
   - 一括操作
   - エラー詳細表示

5. **エラーエクスポート**
   - 除外行のCSVダウンロード
   - エラー理由の確認

6. **最終アップロード**
   - 承認データの整合性確認
