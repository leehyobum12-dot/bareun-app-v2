// 휴대폰 목록에서 식당 한 줄이 올 자리 (StoreRow와 같은 칸)
export default function StoreRowWait() {
  return (
    <div className="m-row" aria-hidden="true">
      <span className="skeleton m-row-wait-dish" />
      <div className="wait-text"><span className="skeleton wait-line wait-line--title" /><span className="skeleton wait-line wait-line--long" /><span className="skeleton wait-line wait-line--short" /></div>
    </div>
  )
}
