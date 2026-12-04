Page({
  data: {
    title: '首页',
    tip: '认证完成后回到首页，可继续发布资源、我想对接、报名会员活动。',
  },

  handleBackToAuth() {
    wx.navigateTo({ url: '/pkg-member/auth/index' });
  },
});
