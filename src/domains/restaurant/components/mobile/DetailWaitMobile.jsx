// 휴대폰 가게 상세가 올 자리 (DetailHead, DetailFacts와 같은 순서)
export default function DetailWaitMobile({ close }) {
  return (
    <>
      {close}
      <div className="m-detail-wait" aria-hidden="true">
        <span className="skeleton wait-dot" />
        <span className="skeleton wait-line wait-line--title" />
        <span className="skeleton wait-line wait-line--short" />
        {[0, 1, 2, 3].map((i) => <span key={i} className="skeleton m-detail-wait-row" />)}
      </div>
    </>
  )
}
