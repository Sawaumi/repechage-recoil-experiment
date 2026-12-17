// ==== SECTION: 素体设计尺寸（米），不含头盔和外甲 ====
// 中立位鞋底 0，髋中心 .94，头中心 1.59，头套顶 1.694。
// 先把放样空间标定为 1.83 m，再独立应用面板倍率。
export const restHeight = 1.694;
export const baseScale = 1.83 / restHeight;
export const upperArm = .300;
export const forearm = .250;
export const shoulderY = upperArm / 2;
export const elbowY = forearm / 2;
