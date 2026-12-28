// 個人の設定に左右されないよう、試験では公開用の例を読む。ほかの import より先に書く。
import {fileURLToPath} from 'node:url'
process.env.MORNING_STUDIO_CONFIG=fileURLToPath(new URL('../examples/studio-config.example.json',import.meta.url))
