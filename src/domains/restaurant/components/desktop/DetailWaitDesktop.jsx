// PC 가게 상세가 올 자리 (DetailPanel과 같은 순서)
export default function DetailWaitDesktop({ close }) {
  return (
    <>
      <div className="d-top"><span />{close}</div>
      <div className="d-wait" aria-hidden="true">
        <div className="d-head">
          <span className="skeleton wait-dot" />
          <div className="wait-text"><span className="skeleton wait-line wait-line--title" /><span className="skeleton wait-line wait-line--short" /></div>
        </div>
        {[0, 1, 2].map((i) => <span key={i} className="skeleton d-wait-row" />)}
      </div>
    </>
  )
}
