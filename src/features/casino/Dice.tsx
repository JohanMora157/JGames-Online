import {useState,type CSSProperties} from 'react'
import {Link} from 'react-router-dom'
import {choices,money,type Command,type Session} from './api'

const dots=['','5','19','159','1379','13579','134679']
export function Pair({faces=[5,3]}:{faces?:number[]}){
 return <div className="c-pair">{faces.map((face,i)=><div key={i} className="c-die" aria-label={'Dado '+face} role="img">
 {Array.from({length:9},(_,j)=><i key={j} style={{visibility:dots[face].includes(String(j+1))?'visible':'hidden'}}/>)}</div>)}</div>
}

export default function Dice({s,send,busy}:{s:Session,send:(cmd:Command)=>void,busy:boolean}){
 const [choice,pick]=useState<keyof typeof choices>('low')
 const [chips,set]=useState([1000])
 const amount=chips.reduce((a,b)=>a+b,0)
 const last=s.last?.game==='dice'?s.last:null
 const cap=Math.min(10000,s.balance)
 return <div className="c-layout">
 <div className="c-felt"><span>✦　 DADOS　 ✦</span>
 <Pair key={s.rounds} faces={last?.faces}/>
 <div role="status">{last?<><strong>{last.faces.join(' + ')} = {last.faces[0]+last.faces[1]} · {choices[last.choice as keyof typeof choices]}</strong>
 <div>Apuesta {money(last.amount)} · Retorno {money(last.gross)} · Neto {money(last.net)}</div>{last.position && 'Puesto al lanzar · '+last.position}</>:'Elige una predicción y lanza'}</div></div>
 <fieldset disabled={busy} className="c-panel"><div className="c-row">{Object.entries(choices).map(([id,label])=><button key={id} aria-pressed={choice===id} onClick={()=>pick(id as keyof typeof choices)}>{label}</button>)}</div>
 <p>{choice==='seven'?'6 de 36 · ×6':'15 de 36 · ×12/5'} · Retorno si aciertas <b>{money(choice==='seven'?amount*6:amount*12/5)}</b></p>
 <div className="c-row">{[100,500,1000,5000,10000].map((chip,i)=><button className="c-chip" key={chip} style={{'--chip':['#44638d','#99374c','#26735a','#764885','#8c5519'][i]} as CSSProperties} disabled={amount+chip>cap} onClick={()=>set([...chips,chip])}>{money(chip)}</button>)}</div>
 <p>Importe <strong>{money(amount)}</strong> · 100 a 10.000</p>
 <div className="c-row"><button disabled={!amount} onClick={()=>set(chips.slice(0,-1))}>Deshacer</button><button disabled={!amount} onClick={()=>set([])}>Limpiar</button></div>
 <button className="c-primary" disabled={!amount||amount>cap} onClick={()=>send({op:'dice',amount,choice})}>Lanzar dados</button>
 {amount>cap?'Elige un importe menor.':!amount?'Añade una ficha.':null}
 <Link to="/casino/clasificaciones?juego=dice">Top 10 de Dados ↗</Link></fieldset></div>
}
