---
title: "Testing GlusterFS and Ceph performance"
date: 2016-02-26
draft: false
description: "Shared storage does not have to come from an expensive appliance. Here I build a GlusterFS cluster and a Ceph cluster on ordinary servers running Xen, and measure both from two different clients to see how they perform before choosing one."
---

### A. Host/Virtual Machines Configuration

#### 1. Virtual Machines

##### 1.1 GlusterFS VMs

Hostname | gfs1 | gfs2 | gfs3
--- | --- | --- | ---
Operating System | CentOS 6.5 | CentOS 6.5 | CentOS 6.5
RAM | 2 GB | 2 GB | 2 GB
Disk | 100 GB | 100 GB | 100 GB
Network | Bridged | Bridged | Bridged
IP Address | 192.168.26.234 | 192.168.26.235 | 192.168.26.236

##### 1.2 Ceph VMs

Hostname | ceph1 | ceph2 | ceph3
--- | --- | --- | ---
Operating System | CentOS 6.5 | CentOS 6.5 | CentOS 6.5
RAM | 2 GB | 2 GB | 2 GB
Disk | 100 GB | 100 GB | 100 GB
Network | Bridged | Bridged | Bridged
IP Address | 192.168.26.237 | 192.168.26.238 | 192.168.26.239

##### 1.3 Client VMs

Hostname | client1 | client2
--- | --- | ---
Operating System | CentOS 6.5 | Ubuntu 12.04
RAM | 2 GB | 2 GB
Disk | 100 GB | 100 GB
Network | Bridged | Bridged
IP Address | 192.168.26.240 | 192.168.26.241

#### 2. Host Machines

Hostname | server1 | server2 | server3 | server4
--- | --- | --- | --- | ---
OS | CentOS 6.5 | CentOS 6.5 | CentOS 6.5 | CentOS 6.5
RAM (DDR3) | 4 GB | 4 GB | 4 GB | 4 GB
Disk (7200 RPM) | 300 GB | 300 GB | 300 GB | 300 GB
Network (1 Gb) | NAT+Bridged | NAT+Bridged | NAT+Bridged | NAT+Bridged
IP Address | 192.168.26.230 | 192.168.26.231 | 192.168.26.232 | 192.168.26.233

### B. Install Hypervisor and configure VMs

#### 1. Installing the hypervisor

1. Install Xen4 CentOS stack from the repository;
```
# yum install centos-release-xen
```

2. Install Xen itself;
```
# yum install xen
```

3. With the default installation, the host still boots its normal Linux kernel, so we need to change the boot order so that Xen starts first and the host operating system runs as dom0. The `centos-release-xen` installer includes a script called `grub-bootxen.sh` which will change the boot order configuration of the host operating system with a predefined value;
```
# /usr/bin/grub-bootxen.sh
```
Which will change `/boot/grub/grub.conf` to the following configuration;
```
# cat /boot/grub/grub.conf | more
title CentOS (x.x.xx-x.elx.centos.alt.x86_64)
root (hd0,0)
kernel /xen.gz dom0_mem=1024M,max:1024M loglvl=all guest_loglvl=all
module /vmlinuz-x.x.xx-x.elx.centos.alt.x86_64 ro root=/dev/mapper/vg_xen01-lv_root rd_LVM_LV=vg_xen01/lv_swap rd_NO_LUKS KEYBOARDTYPE=pc KEYTABLE=uk rd_NO_MD LANG=en_GB rd_LVM_LV=vg_xen01/lv_root SYSFONT=latarcyrheb-sun16 crashkernel=auto rd_NO_DM rhgb quiet
module /initramfs-x.x.xx-x.elx.centos.alt.x86_64.img
```

4. Reboot the server. After the reboot, start `xend` and verify that Xen is loaded properly;
```
# /etc/init.d/xend start
# xm info
```

5. Now we need to install `libvirt` which will create an internal NAT network for the virtual machines behind the default network card. To install `libvirt` and its dependencies, we will use the following command;
```
# yum install libvirt python-virtinst libvirt-daemon-xen
```
Restart `dom0` machine to make it active.

6. Now install `virt-manager` which is a GUI based virtual machine manager interface for Xen;
```
# yum install virt-manager
# /etc/init.d/libvirtd start
```

7. Since we need to access these virtual machines from other virtual machines hosted in other servers, we need to have a bridged network connection for the guest machines and use it as their default interface. To do so, we will copy the current configuration from `ifcfg-eth0` and will make the necessary changes to create a bridged network;
```
# cp /etc/sysconfig/network-scripts/ifcfg-eth0 /etc/sysconfig/network-scripts/ifcfg-br0
# vi /etc/sysconfig/network-scripts/ifcfg-br0
DEVICE=br0
TYPE=Bridge
```
And attach `eth0` to the bridge. The IP address stays in `ifcfg-br0` and has to be removed from `ifcfg-eth0`;
```
# vi /etc/sysconfig/network-scripts/ifcfg-eth0
BRIDGE=br0
```

8. Now we need to restart the network service;
```
# /etc/init.d/network restart
```

9. Xen is ready and we can start installing virtual machines there.

#### 2. Installing virtual machines for GlusterFS/Ceph/Client

Based on the above host machine configuration, we need to create 8 virtual machines, out of which 3 machines will be used for GlusterFS and 3 machines will be used for Ceph. The remaining 2 machines will be used as client machines. Out of these 8 machines, 7 of them will have CentOS 6.5 and one of the client machines will have Ubuntu 12.04.

Below is a sample configuration used to create 7 CentOS virtual machines;
```
# virt-install \
--name=gfs1 \
--file=/var/lib/libvirt/images/gfs1.img \
--file-size=100 \
--nonsparse \
--vcpus=1 \
--ram=2048 \
--cdrom=/dev/sr0 \
--network=bridge:br0 \
--os-type=linux \
--os-variant=rhel6
```
Below is the configuration used to create 1 Ubuntu virtual machine;
```
# virt-install \
--name=client2 \
--file=/var/lib/libvirt/images/client2.img \
--file-size=100 \
--nonsparse \
--vcpus=1 \
--ram=2048 \
--cdrom=/dev/sr0 \
--network=bridge:br0 \
--os-type=linux \
--os-variant=ubuntuprecise
```

#### 3. Post installation requirements

1. Configure network for all of these virtual machines
2. Configure `/etc/hosts` file so that they can resolve each other hostname to IP
3. Disable `SELinux` (this is for the test only, keep it enabled in production)
4. Install `openssh-clients` and `vi` for work purpose

### C. Installing and configuring GlusterFS

> *gfs1 – Admin node + Gluster node 1*  
> *gfs2 – Gluster node 2*  
> *gfs3 – Gluster node 3*  
> *client1 – CentOS*  
> *client2 – Ubuntu*

#### 1. Install GlusterFS on the storage servers

1. Installing required packages since we have installed the minimal version of CentOS;
```
# yum install wget
```

2. At first, we will add GlusterFS repo in our repositories;
```
# wget -P /etc/yum.repos.d http://download.gluster.org/pub/gluster/glusterfs/LATEST/CentOS/glusterfs-epel.repo
```

3. Now installing Gluster in those three servers one by one;
```
# yum install glusterfs glusterfs-server glusterfs-fuse
```

4. GlusterFS is installed, now start it for the first time;
```
# /etc/init.d/glusterd start
```

5. Check the installed version of the GlusterFS;
```
# glusterfsd --version
glusterfs x.x.x built on Apr 23 2014 12:53:55
Repository revision: git://git.gluster.com/glusterfs.git
Copyright (c) 2006-2013 Red Hat, Inc. http://www.redhat.com/
```

6. Finally, we want GlusterFS to start automatically at startup. To do that, we will use the following command;
```
# chkconfig glusterd on
```

#### 2. Installing GlusterFS on the client machines

1. The client only requires `glusterfs` and `glusterfs-fuse` to communicate with the servers;
```
# yum -y install glusterfs glusterfs-fuse
```
For client2 (Ubuntu OS), install the client package;
```
# apt-get install glusterfs-client
```

2. Now check the installed version of the GlusterFS;
```
# glusterfsd --version
glusterfs x.x.x built on Jun 24 2014 15:09:41
Repository revision: git://git.gluster.com/glusterfs.git
Copyright (c) 2006-2013 Red Hat, Inc. http://www.redhat.com/
```

#### 3. Creating a trusted pool among the storage servers

1. To create a trusted pool, we have to make sure that all these servers can resolve each other hostname, we will manually enter this information in the `/etc/hosts` file to map IP to hostname;
```
# vi /etc/hosts
192.168.26.230    server1
192.168.26.231    server2
192.168.26.232    server3
192.168.26.233    server4
192.168.26.234    gfs1
192.168.26.235    gfs2
192.168.26.236    gfs3
192.168.26.237    ceph1
192.168.26.238    ceph2
192.168.26.239    ceph3
192.168.26.240    client1
192.168.26.241    client2
```

2. We need to restart the network service to make this change effective;
```
# /etc/init.d/network restart
```

3. Now we will probe from `gfs1` to `gfs2` and from `gfs1` to `gfs3`. We are not going to probe `localhost/gfs1`, since we are running these commands from this machine;
```
# gluster peer probe gfs2
Probe successful
# gluster peer probe gfs3
Probe successful
```

4. Finally, verify the newly created trusted pool and check if all the servers are participating or not;
```
# gluster peer status
Number of Peers: 2
Hostname: gfs2
Uuid: 1d6711ad-880c-48de-a81d-9bfa06adf775
State: Peer in Cluster (Connected)
Hostname: gfs3
Uuid: cbda474e-efd7-4bc8-9c6c-4456bf4ec1b6
State: Peer in Cluster (Connected)
```

#### 4. Creating a distributed volume in the trusted pool

1. Create the first volume, `dist-volume` for all these three servers. We use `force` because the directories are on the system disk;
```
# gluster volume create dist-volume gfs1:/dist1 gfs2:/dist2 gfs3:/dist3 force
volume create: dist-volume: success: please start the volume to access data
```

2. Volume has been created without any error, now start the volume;
```
# gluster volume start dist-volume
volume start: dist-volume: success
```

3. Check if the TCP connections between the three servers are functional or not. Run this on each server;
```
# netstat -tap | grep glusterfsd
tcp        0      0 *:49152                     *:*                         LISTEN      3858/glusterfsd     
tcp        0      0 gfs1:exp1                   gfs1:24007                  ESTABLISHED 3858/glusterfsd     
tcp        0      0 gfs1:49152                  gfs2:1016                   ESTABLISHED 3858/glusterfsd     
tcp        0      0 gfs1:49152                  gfs1:1020                   ESTABLISHED 3858/glusterfsd     
tcp        0      0 gfs1:49152                  gfs3:1016                   ESTABLISHED 3858/glusterfsd 
# netstat -tap | grep glusterfsd
tcp        0      0 *:49152                     *:*                         LISTEN      3716/glusterfsd     
tcp        0      0 gfs2:exp1                   gfs2:24007                  ESTABLISHED 3716/glusterfsd     
tcp        0      0 gfs2:49152                  gfs2:1020                   ESTABLISHED 3716/glusterfsd     
tcp        0      0 gfs2:49152                  gfs3:1015                   ESTABLISHED 3716/glusterfsd     
tcp        0      0 gfs2:49152                  gfs1:1014                   ESTABLISHED 3716/glusterfsd 
# netstat -tap | grep glusterfsd
tcp        0      0 *:49152                     *:*                         LISTEN      3733/glusterfsd     
tcp        0      0 gfs3:exp1                   gfs3:24007                  ESTABLISHED 3733/glusterfsd     
tcp        0      0 gfs3:49152                  gfs1:1013                   ESTABLISHED 3733/glusterfsd     
tcp        0      0 gfs3:49152                  gfs3:1020                   ESTABLISHED 3733/glusterfsd     
tcp        0      0 gfs3:49152                  gfs2:1015                   ESTABLISHED 3733/glusterfsd     
```

4. Finally, verify volume information;
```
# gluster volume info
Volume Name: dist-volume
Type: Distribute
Volume ID: 6bc03033-1df5-45a6-ba9e-aa34786df129
Status: Started
Number of Bricks: 3
Transport-type: tcp
Bricks:
Brick1: gfs1:/dist1
Brick2: gfs2:/dist2
Brick3: gfs3:/dist3
```

5. Now, we need to verify if this distributed volume, `dist-volume` is actually working as it is supposed to or not. From `client1`, we will mount this volume and then create some files, download a file from the internet and check if these files are distributed among those three servers. At first, we need to create a directory in the client machine to mount the disk and then mount it;
```
# mkdir /mnt/distributed
# mount.glusterfs gfs1:/dist-volume /mnt/distributed/
```

6. Verify if it is mounted properly;
```
# mount
/dev/xvda2 on / type ext4 (rw)
proc on /proc type proc (rw)
sysfs on /sys type sysfs (rw)
devpts on /dev/pts type devpts (rw,gid=5,mode=620)
tmpfs on /dev/shm type tmpfs (rw)
/dev/xvda1 on /boot type ext4 (rw)
none on /proc/sys/fs/binfmt_misc type binfmt_misc (rw)
gfs1:/dist-volume on /mnt/distributed type fuse.glusterfs (rw,default_permissions,allow_other,max_read=131072)
```

7. Check the available disk space for `client1`;
```
# df -h
Filesystem         Size  Used Avail Use% Mounted on
/dev/xvda2          95G  918M   89G   2% /
tmpfs              938M     0  938M   0% /dev/shm
/dev/xvda1         485M   52M  409M  12% /boot
gfs1:/dist-volume  279G  2.8G  262G   2% /mnt/distributed
```

8. Now create some files from `client1` machine and check if distribution is working among the servers;
```
# cd /mnt/distributed
# touch test1
# touch test2
# touch test3
# touch test4
# touch test5
# touch test6
# touch test7
# touch test8
# touch test9
# touch test10
# wget https://www.kernel.org/pub/linux/kernel/v3.x/linux-3.15.1.tar.xz
```

9. Check if the files are successfully created;
```
# ls -l
total 77813
-rw-r--r-- 1 root root 79679864 Jun 16  2014 linux-3.15.1.tar.xz
-rw-r--r-- 1 root root        0 Feb 18 07:23 test1
-rw-r--r-- 1 root root        0 Feb 18 07:24 test10
-rw-r--r-- 1 root root        0 Feb 18 07:23 test2
-rw-r--r-- 1 root root        0 Feb 18 07:23 test3
-rw-r--r-- 1 root root        0 Feb 18 07:23 test4
-rw-r--r-- 1 root root        0 Feb 18 07:23 test5
-rw-r--r-- 1 root root        0 Feb 18 07:24 test6
-rw-r--r-- 1 root root        0 Feb 18 07:24 test7
-rw-r--r-- 1 root root        0 Feb 18 07:24 test8
-rw-r--r-- 1 root root        0 Feb 18 07:24 test9
```

10. Finally, check from all these three servers to see if these 11 files are distributed or not;
```
# ls -l /dist1/
total 0
-rw-r--r-- 2 root root 0 Feb 18 07:24 test10
-rw-r--r-- 2 root root 0 Feb 18 07:23 test3
-rw-r--r-- 2 root root 0 Feb 18 07:24 test6
-rw-r--r-- 2 root root 0 Feb 18 07:24 test7
# ls -l /dist2/
total 77820
-rw-r--r-- 2 root root 79679864 Jun 16  2014 linux-3.15.1.tar.xz
-rw-r--r-- 2 root root        0 Feb 18 07:23 test1
-rw-r--r-- 2 root root        0 Feb 18 07:23 test2
-rw-r--r-- 2 root root        0 Feb 18 07:23 test4
-rw-r--r-- 2 root root        0 Feb 18 07:23 test5
-rw-r--r-- 2 root root        0 Feb 18 07:24 test9
# ls -l /dist3/
total 0
-rw-r--r-- 2 root root 0 Feb 18 07:24 test8
```

11. We can see that all the files are distributed among all three storage servers.

#### 5. Creating a replicated volume in the trusted pool

1. Create the first replicated volume, `rep-volume` for all these three servers;
```
# gluster volume create rep-volume replica 3 gfs1:/rep1 gfs2:/rep2 gfs3:/rep3 force
volume create: rep-volume: success: please start the volume to access data
```

2. Volume has been created without any error, now start the volume;
```
# gluster volume start rep-volume
volume start: rep-volume: success
```

3. Finally, verify volume information;
```
# gluster volume info rep-volume
Volume Name: rep-volume
Type: Replicate
Volume ID: f7765efe-163f-42ab-9fd9-41df18db0f9c
Status: Started
Number of Bricks: 1 x 3 = 3
Transport-type: tcp
Bricks:
Brick1: gfs1:/rep1
Brick2: gfs2:/rep2
Brick3: gfs3:/rep3
```

4. Now, we need to verify if this replicated volume, `rep-volume` is actually working as it is supposed to or not. From `client1`, we will mount this volume and then create some files and check if they are completely replicated among those three servers or not. At first, we need to create a directory in the client machine to mount the disk and then mount it;
```
# mkdir /mnt/replicated
# mount.glusterfs gfs1:/rep-volume /mnt/replicated/
```

5. Verify if it is mounted properly;
```
# mount
/dev/xvda2 on / type ext4 (rw)
proc on /proc type proc (rw)
sysfs on /sys type sysfs (rw)
devpts on /dev/pts type devpts (rw,gid=5,mode=620)
tmpfs on /dev/shm type tmpfs (rw)
/dev/xvda1 on /boot type ext4 (rw)
none on /proc/sys/fs/binfmt_misc type binfmt_misc (rw)
gfs1:/dist-volume on /mnt/distributed type fuse.glusterfs (rw,default_permissions,allow_other,max_read=131072)
gfs1:/rep-volume on /mnt/replicated type fuse.glusterfs (rw,default_permissions,allow_other,max_read=131072)
```

6. Check the available disk space for `client1`;
```
# df -h
Filesystem         Size  Used Avail Use% Mounted on
/dev/xvda2          95G  918M   89G   2% /
tmpfs              938M     0  938M   0% /dev/shm
/dev/xvda1         485M   52M  409M  12% /boot
gfs1:/dist-volume  279G  2.8G  262G   2% /mnt/distributed
gfs1:/rep-volume    91G  926M   85G   2% /mnt/replicated
```

7. Now create some files from `client1` machine and check if replication is working among the servers;
```
# cd /mnt/replicated
# touch rep1
# touch rep2
# touch rep3
# touch rep4
```

8. Check if the files are successfully created;
```
# ls -l
total 0
-rw-r--r-- 1 root root 0 Feb 18 07:43 rep1
-rw-r--r-- 1 root root 0 Feb 18 07:43 rep2
-rw-r--r-- 1 root root 0 Feb 18 07:43 rep3
-rw-r--r-- 1 root root 0 Feb 18 07:43 rep4
```

9. Now check from all these three servers to see if these 4 files are replicated or not;
```
# ls -l /rep1/
total 0
-rw-r--r-- 2 root root 0 Feb 18 07:43 rep1
-rw-r--r-- 2 root root 0 Feb 18 07:43 rep2
-rw-r--r-- 2 root root 0 Feb 18 07:43 rep3
-rw-r--r-- 2 root root 0 Feb 18 07:43 rep4
# ls -l /rep2/
total 0
-rw-r--r-- 2 root root 0 Feb 18 07:43 rep1
-rw-r--r-- 2 root root 0 Feb 18 07:43 rep2
-rw-r--r-- 2 root root 0 Feb 18 07:43 rep3
-rw-r--r-- 2 root root 0 Feb 18 07:43 rep4
# ls -l /rep3/
total 0
-rw-r--r-- 2 root root 0 Feb 18 07:43 rep1
-rw-r--r-- 2 root root 0 Feb 18 07:43 rep2
-rw-r--r-- 2 root root 0 Feb 18 07:43 rep3
-rw-r--r-- 2 root root 0 Feb 18 07:43 rep4
```

10. We can see that all the files are replicated among all three servers.

#### 6. Creating a striped volume in the trusted pool

1. Now create the first striped volume, `stripe-volume` for all these three servers;
```
# gluster volume create stripe-volume stripe 3 gfs1:/stripe1 gfs2:/stripe2 gfs3:/stripe3 force
volume create: stripe-volume: success: please start the volume to access data
```

2. Volume has been created without any error, now start the volume;
```
# gluster volume start stripe-volume
volume start: stripe-volume: success
```

3. Finally, verify volume information;
```
# gluster volume info stripe-volume
Volume Name: stripe-volume
Type: Stripe
Volume ID: 2eb5e39e-c891-4cc9-be5d-1315b284e0e1
Status: Started
Number of Bricks: 1 x 3 = 3
Transport-type: tcp
Bricks:
Brick1: gfs1:/stripe1
Brick2: gfs2:/stripe2
Brick3: gfs3:/stripe3
```

4. Now, we need to verify if this striped volume, `stripe-volume` is actually working as it is supposed to or not. From `client1`, we will mount this volume and then create a large file and check if it is striped among those three servers or not. At first, we need to create a directory in the client machine to mount the disk and then mount it;
```
# mkdir /mnt/striped
# mount.glusterfs gfs1:/stripe-volume /mnt/striped/
```

5. Verify if it is mounted properly;
```
# mount
/dev/xvda2 on / type ext4 (rw)
proc on /proc type proc (rw)
sysfs on /sys type sysfs (rw)
devpts on /dev/pts type devpts (rw,gid=5,mode=620)
tmpfs on /dev/shm type tmpfs (rw)
/dev/xvda1 on /boot type ext4 (rw)
none on /proc/sys/fs/binfmt_misc type binfmt_misc (rw)
gfs1:/dist-volume on /mnt/distributed type fuse.glusterfs (rw,default_permissions,allow_other,max_read=131072)
gfs1:/rep-volume on /mnt/replicated type fuse.glusterfs (rw,default_permissions,allow_other,max_read=131072)
gfs1:/stripe-volume on /mnt/striped type fuse.glusterfs (rw,default_permissions,allow_other,max_read=131072)
```

6. Check the available disk space for `client1`;
```
# df -h
Filesystem           Size  Used Avail Use% Mounted on
/dev/xvda2            95G  918M   89G   2% /
tmpfs                938M     0  938M   0% /dev/shm
/dev/xvda1           485M   52M  409M  12% /boot
gfs1:/dist-volume    279G  2.8G  262G   2% /mnt/distributed
gfs1:/rep-volume      91G  926M   85G   2% /mnt/replicated
gfs1:/stripe-volume  279G  2.8G  262G   2% /mnt/striped
```

7. We are going to create a 100 GB file and check if it is striped among these three servers or not;
```
# dd if=/dev/zero of=/mnt/striped/striped-image.img bs=102400k count=1000
1000+0 records in
1000+0 records out
104857600000 bytes (105 GB) copied, 1014.37 s, 103 MB/s
```

8. Now check from all these three servers to see if this file is striped or not;
```
# ls -lh /stripe1/
total 33G
-rw-r--r-- 2 root root 33G Feb 18 12:48 striped-image.img
# ls -lh /stripe2/
total 33G
-rw-r--r-- 2 root root 33G Feb 18 12:49 striped-image.img
# ls -lh /stripe3/
total 33G
-rw-r--r-- 2 root root 33G Feb 18 12:51 striped-image.img
```

9. We can see that the file is striped among all three servers.

### D. Installing and configuring Ceph

> *ceph1 – Admin node + Ceph node 1 (Monitor daemon, Object storage)*  
> *ceph2 – Ceph node 2 (Monitor daemon, Object storage)*  
> *ceph3 – Ceph node 3 (Monitor daemon, Object storage)*  
> *client1 – CentOS*  
> *client2 – Ubuntu*

#### 1. Install Ceph on the storage servers

1. Create a new Ceph user and set password. Do this and the next step on all three Ceph servers and both clients;
```
# useradd -d /home/ceph -m ceph
# passwd ceph
```

2. Give this new user root privileges;
```
# echo "ceph ALL = (root) NOPASSWD:ALL" | sudo tee /etc/sudoers.d/ceph
# chmod 440 /etc/sudoers.d/ceph
```

3. *Special note:* All CentOS machines have to allow the `ceph` user to run `sudo` without a terminal;
```
# sudo visudo
```
And add the following line;
```
Defaults:ceph !requiretty
```

4. Configure NTP to sync the time between nodes;
```
# yum install ntp
# /etc/init.d/ntpd start
# chkconfig ntpd on
```

5. Add Ceph repository to the Admin node (ceph1);
```
# sudo vi /etc/yum.repos.d/ceph.repo
```
And add the following lines;
```
[ceph-noarch]
name=Ceph noarch packages
baseurl=http://ceph.com/rpm-firefly/el6/noarch
enabled=1
gpgcheck=1
type=rpm-md
gpgkey=https://ceph.com/git/?p=ceph.git;a=blob_plain;f=keys/release.asc
```
Update the repository;
```
# sudo yum update
```

6. Install `ceph-deploy`;
```
# sudo yum install ceph-deploy
```

7. Create unattended SSH access from ceph1 to the other nodes. Run this as the `ceph` user;
```
# ssh-keygen
```
Edit SSH config file so that it always uses the `ceph` user;
```
# vi ~/.ssh/config
```
Add the following lines in the file;
```
Host ceph1
Hostname ceph1
User ceph
Host ceph2
Hostname ceph2
User ceph
Host ceph3
Hostname ceph3
User ceph
Host client1
Hostname client1
User ceph
Host client2
Hostname client2
User ceph
```
Give permission to this file;
```
# chmod 600 ~/.ssh/config
```
Now copy this SSH public key to all the nodes;
```
# ssh-copy-id ceph1
# ssh-copy-id ceph2
# ssh-copy-id ceph3
# ssh-copy-id client1
# ssh-copy-id client2
```

8. Create directory for Ceph Cluster in the Admin node;
```
# mkdir ceph-cluster
# cd ceph-cluster
```

9. Configure Ceph Cluster;
```
# ceph-deploy new ceph1 ceph2 ceph3
```

10. Deploy Ceph on all nodes;
```
# ceph-deploy install ceph1 ceph2 ceph3
```

11. Disable `cephx` authentication which is used between the nodes to authenticate each other. In this way we have less operational overhead during the test, but keep it enabled in production;
```
# vi /home/ceph/ceph-cluster/ceph.conf
```
Add the following lines;
```
auth_cluster_required=none
auth_service_required=none
auth_client_required=none
mon_clock_drift_allowed=10
```

12. Create the monitors with this configuration and gather the keys;
```
# ceph-deploy --overwrite-conf mon create-initial
```

13. Create a directory in each storage node where Ceph will keep its data;
```
# sudo mkdir /ceph-storage1
# sudo mkdir /ceph-storage2
# sudo mkdir /ceph-storage3
```
`/ceph-storage1` is on ceph1, `/ceph-storage2` is on ceph2 and `/ceph-storage3` is on ceph3.

14. Prepare Object Storage Daemon;
```
# ceph-deploy osd prepare ceph1:/ceph-storage1 ceph2:/ceph-storage2 ceph3:/ceph-storage3
```

15. Activate Object Storage Daemon;
```
# ceph-deploy osd activate ceph1:/ceph-storage1 ceph2:/ceph-storage2 ceph3:/ceph-storage3
```

16. Configure Meta Data Server. This is only needed for the CephFS file system and not for the block devices that we test here;
```
# ceph-deploy admin ceph1
# ceph-deploy mds create ceph1
```

17. Check MDS status and the health of the cluster;
```
# ceph mds stat
e32: 1/1/1 up {0=ceph=up:active}
# ceph health
```

#### 2. Ceph Client Installation

1. From Admin node (ceph1), install Ceph client;
```
# ceph-deploy install client1 client2
```

2. From Admin node (ceph1), copy Ceph configuration file and keyring to client1 and client2;
```
# ceph-deploy admin client1 client2
```

3. From client node (client1), create a Block Device Image of 100 GB in Ceph;
```
# rbd create storage1 --size 102400
```

4. Map the image to a block device;
```
# sudo rbd map storage1
```

5. Check RBD mapping;
```
# rbd showmapped
id  pool  image     snap  device
1   rbd   storage1  -     /dev/rbd1
```

6. Use this block device and create an `ext4` file system;
```
# sudo mkfs.ext4 /dev/rbd/rbd/storage1
```

7. Mount the file system in client machine;
```
# sudo mkdir /mnt/storage1
# sudo mount /dev/rbd/rbd/storage1 /mnt/storage1
```

8. Check the file system;
```
# df -h
```

9. Do step 3-8 for client2 and here Block Device Image will be `storage2` and mount point will be `/mnt/storage2`.

### E. Installing Benchmark Tools

#### 1. Installing iozone

1. Since we are using 64-bit operating system, it will be good if we use 64-bit version of iozone. But iozone only provides 32-bit version of RPM package, so we will use Source RPM, compile it to a 64-bit RPM package and then install it. Initially, we will install `rpm-build`, `make` and `gcc` to resolve the dependencies for `rpmbuild`;
```
# yum install rpm-build
# yum install make
# yum install gcc
```

2. Now we will download iozone source RPM from the authors site and rebuild it according to our OS architecture;
```
# cd /tmp/
# wget http://iozone.org/src/current/iozone-3-424.src.rpm
# rpmbuild --rebuild iozone-3-424.src.rpm
```

3. The newly built RPM package will be stored in the following location, from there we can install the package;
```
# cd ~/rpmbuild/RPMS/x86_64/
# rpm -ivh iozone-3-424.x86_64.rpm
```

4. Finally, iozone is installed in the following location and we can run iozone from here;
```
# cd /opt/iozone/bin/
# ./iozone -a
```

5. For client2 (Ubuntu OS), iozone is available in the default repository;
```
# apt-get install iozone3
```

#### 2. Installing Bonnie++

1. Bonnie++ does not come with the default CentOS repo list. So we have to first download the `RPMForge` repository package, add it and then we can install Bonnie++;
```
# rpm --import http://apt.sw.be/RPM-GPG-KEY.dag.txt
# rpm -K rpmforge-release-0.5.3-1.el6.rf.*.rpm
# rpm -i rpmforge-release-0.5.3-1.el6.rf.*.rpm
```

2. Now we can install Bonnie++ using yum;
```
# yum install bonnie++
```

3. For client2, Bonnie++ is available in the default repository;
```
# apt-get install bonnie++
```

The results below are from iozone and dd.

### F. Results

#### 1. IOzone

Run iozone with a 10 GB file for each process. For GlusterFS, run it from the mounted directory;
```
# cd /mnt/distributed
# /opt/iozone/bin/iozone -t 4 -r 512k -s 10g -i 0 -i 1 -i 2 | tee -a /root/client1/Distributed/iozone-10g-512k.txt
```
On client2, the command is `iozone`. For Ceph, run it from `/mnt/storage1` on client1 and `/mnt/storage2` on client2.

`/mnt/distributed` – we are using the Gluster distributed volume mounted in the client machines. iozone creates its dummy files (such as, iozone.DUMMY.1, iozone.DUMMY.2, iozone.DUMMY.3, iozone.DUMMY.4) in the directory where it runs, to measure the throughput.

[Parameters]

- `-r` – Record size or Block size, we have tested with 512k, 1024k and 2048k
- `-t` – indicates iozone to run in throughput mode, we have used 4 threads/processes during the measurement
- `-s` – size of the file for each process, here it is 10 GB
- `-i 0` – write and rewrite
- `-i 1` – read and reread
- `-i 2` – random read and random write

We are exporting the result in the txt file to create graph afterwards.

*Total number of testing in IOzone:*
- iozone-100m-512k.txt
- iozone-100m-1024.txt
- iozone-100m-2048.txt
- iozone-1g-512k.txt
- iozone-1g-1024.txt
- iozone-1g-2048.txt
- iozone-4g-512k.txt
- iozone-4g-1024.txt
- iozone-4g-2048.txt
- iozone-8g-512k.txt
- iozone-8g-1024.txt
- iozone-8g-2048.txt
- iozone-10g-512k.txt
- iozone-10g-1024.txt
- iozone-10g-2048.txt

We cannot completely rely on the 100 MB and 1 GB tests because the file is buffered in memory while its size is less than the memory, so we will only focus on 4 GB, 8 GB and 10 GB measurement and 1 GB will be only used for reference.

##### 1.1 iozone performance in GlusterFS

In this experiment, we are using the Gluster file system distributed volume which is mounted in the client machine and this directory is used to create dummy files (for example iozone.DUMMY.1, iozone.DUMMY.2 etc) for I/O benchmarking. We have used different block sizes (512K, 1024K, 2048K) and different file sizes (1 GB, 4 GB, 8 GB, 10 GB) to get more diverse results. All the testing is run in throughput mode with 4 threads/processes and we have taken the average throughput per process.

In the two charts below, all the file operations are better in client1 than client2, and Random read is the slowest operation on both machines. Client2 works better on Write and Re-write than on the other file operations. In Random read operation on client1, the bigger the block size, the better the performance gets.

The client1 values of around 220 MB/s are higher than a 1 Gb network can carry, which is about 117 MB/s. They probably include caching or traffic that stayed inside one physical server, so do not take them as the real speed of the storage. The dd result in the next section is the reliable value for GlusterFS.

*GlusterFS CentOS Client*

![GlusterFS CentOS Client](gfs1-iozone.png)

*GlusterFS Ubuntu Client*

![GlusterFS Ubuntu Client](gfs2-iozone.png)

##### 1.2 iozone performance in Ceph

Here we are using the Ceph block device with an `ext4` file system on it. Client1 is a little better than client2, and Random read is again the slowest operation on both machines. With 4 GB, 8 GB and 10 GB files, Write is 24-27 MB/s per process on client1 and 18-20 MB/s on client2, and Read is 19-21 MB/s on client1 and 14-16 MB/s on client2.

*Ceph CentOS Client*

![Ceph CentOS Client](cfs1-iozone.png)

*Ceph Ubuntu Client*

![Ceph Ubuntu Client](cfs2-iozone.png)

#### 2. dd

`oflag=direct` skips the memory cache of the client, so dd shows the speed of the storage and the network.

##### 2.1 GlusterFS Testbed

###### 2.1.1 client1

1. Writing 1 GB of zero bytes to `/mnt/distributed` with block size=1024k and repeating this 1000 times;
```
# dd if=/dev/zero of=/mnt/distributed/1GB-dist.img bs=1024k count=1000 oflag=direct
```

2. Writing 4 GB of zero bytes to `/mnt/distributed` with block size=1024k and repeating this 4000 times;
```
# dd if=/dev/zero of=/mnt/distributed/4GB-dist.img bs=1024k count=4000 oflag=direct
```

3. Writing 8 GB of zero bytes to `/mnt/distributed` with block size=1024k and repeating this 8000 times;
```
# dd if=/dev/zero of=/mnt/distributed/8GB-dist.img bs=1024k count=8000 oflag=direct
```

4. Writing 10 GB of zero bytes to `/mnt/distributed` with block size=1024k and repeating this 10000 times;
```
# dd if=/dev/zero of=/mnt/distributed/10GB-dist.img bs=1024k count=10000 oflag=direct
```

###### 2.1.2 client2

1. Writing 1 GB of zero bytes to `/mnt/distributed` with block size=1024k and repeating this 1000 times;
```
# dd if=/dev/zero of=/mnt/distributed/1GB-dist.img bs=1024k count=1000 oflag=direct
```

2. Writing 4 GB of zero bytes to `/mnt/distributed` with block size=1024k and repeating this 4000 times;
```
# dd if=/dev/zero of=/mnt/distributed/4GB-dist.img bs=1024k count=4000 oflag=direct
```

3. Writing 8 GB of zero bytes to `/mnt/distributed` with block size=1024k and repeating this 8000 times;
```
# dd if=/dev/zero of=/mnt/distributed/8GB-dist.img bs=1024k count=8000 oflag=direct
```

4. Writing 10 GB of zero bytes to `/mnt/distributed` with block size=1024k and repeating this 10000 times;
```
# dd if=/dev/zero of=/mnt/distributed/10GB-dist.img bs=1024k count=10000 oflag=direct
```

##### 2.2 Ceph Testbed

###### 2.2.1 client1

1. Writing 1 GB of zero bytes to `/mnt/storage1` with block size=1024k and repeating this 1000 times;
```
# sudo dd if=/dev/zero of=/mnt/storage1/1GB-dist.img bs=1024k count=1000 oflag=direct
```

2. Writing 4 GB of zero bytes to `/mnt/storage1` with block size=1024k and repeating this 4000 times;
```
# sudo dd if=/dev/zero of=/mnt/storage1/4GB-dist.img bs=1024k count=4000 oflag=direct
```

3. Writing 8 GB of zero bytes to `/mnt/storage1` with block size=1024k and repeating this 8000 times;
```
# sudo dd if=/dev/zero of=/mnt/storage1/8GB-dist.img bs=1024k count=8000 oflag=direct
```

4. Writing 10 GB of zero bytes to `/mnt/storage1` with block size=1024k and repeating this 10000 times;
```
# sudo dd if=/dev/zero of=/mnt/storage1/10GB-dist.img bs=1024k count=10000 oflag=direct
```

###### 2.2.2 client2

1. Writing 1 GB of zero bytes to `/mnt/storage2` with block size=1024k and repeating this 1000 times;
```
# sudo dd if=/dev/zero of=/mnt/storage2/1GB-dist.img bs=1024k count=1000 oflag=direct
```

2. Writing 4 GB of zero bytes to `/mnt/storage2` with block size=1024k and repeating this 4000 times;
```
# sudo dd if=/dev/zero of=/mnt/storage2/4GB-dist.img bs=1024k count=4000 oflag=direct
```

3. Writing 8 GB of zero bytes to `/mnt/storage2` with block size=1024k and repeating this 8000 times;
```
# sudo dd if=/dev/zero of=/mnt/storage2/8GB-dist.img bs=1024k count=8000 oflag=direct
```

4. Writing 10 GB of zero bytes to `/mnt/storage2` with block size=1024k and repeating this 10000 times;
```
# sudo dd if=/dev/zero of=/mnt/storage2/10GB-dist.img bs=1024k count=10000 oflag=direct
```

##### 2.3 dd Performance for GlusterFS and Ceph

These are the approximate write speeds for the 4 GB, 8 GB and 10 GB files;

Storage | client1 | client2
--- | --- | ---
GlusterFS | 95-102 MB/s | 90-92 MB/s
Ceph | 6-7 MB/s | 5-6 MB/s

GlusterFS is close to the limit of the 1 Gb network. Ceph is much slower here, but it is also doing more work. It keeps more than one copy of the data by default, while the GlusterFS distributed volume keeps only one, and it writes everything to a journal first, which is on the same disk as the data in this setup.

*dd performance (MB/s)*

![dd performance](dd.png)

### G. Summary

Ceph and Gluster are both good technologies for storage, even if their internal structures are different. In this test, Gluster performed better than Ceph, but the two were not keeping the same number of copies. Ceph's own file system, CephFS, is still in development, so I used its block device here. Both support replication with fail-over and load balancing, which is expected in clustered storage. Ceph can be installed and managed very efficiently because a single admin node is capable of managing the entire cluster, where in Gluster the packages have to be installed on every node separately. Both can be deployed in virtual environments and in cloud computing platforms from where clients can manage their user space. These two are open source, which gives an alternative solution to expensive storage systems, and they also support most of the inexpensive commodity hardware.
