import {currentReport} from './lib/report.mjs'

const result=await currentReport()
process.stdout.write(process.argv[2]==='--json'?JSON.stringify(result,null,2)+'\n':result.markdown)
